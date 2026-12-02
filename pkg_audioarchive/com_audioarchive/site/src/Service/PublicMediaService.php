<?php

namespace Punga\Component\Audioarchive\Site\Service;

use Joomla\CMS\Factory;
use Joomla\CMS\Helper\TagsHelper;
use Joomla\CMS\User\User;
use Joomla\Database\DatabaseInterface;
use Joomla\Database\ParameterType;
use Joomla\Filesystem\Path;
use Joomla\Registry\Registry;
use Punga\Component\Audioarchive\Site\Helper\TagDescriptionHelper;

\defined('_JEXEC') or die;

/**
 * @brief Resolve public clips and their protected managed originals.
 */
class PublicMediaService
{
	/** @var DatabaseInterface */
	private DatabaseInterface $database;

	/** @var Registry */
	private Registry $params;

	/** @var User */
	private User $user;

	/**
	 * @brief Construct the public media service.
	 *
	 * @param DatabaseInterface $database Joomla database connection.
	 * @param Registry $params Component parameters.
	 * @param User $user Current visitor.
	 */
	public function __construct(DatabaseInterface $database, Registry $params, User $user)
	{
		$this->database = $database;
		$this->params = $params;
		$this->user = $user;
	}

	/**
	 * @brief Load one published clip visible to the current visitor.
	 *
	 * @param int $id Clip identifier.
	 * @param bool $withTags Whether to load Joomla tags.
	 *
	 * @return object|null Public clip or null.
	 */
	public function getPublicClip(int $id, bool $withTags = true): ?object
	{
		if ($id <= 0)
		{
			return null;
		}

		$database = $this->database;
		$published = 1;
		$available = 1;
		$extension = 'com_audioarchive';
		$fileRole = 'original';
		$now = Factory::getDate()->toSql();
		$levels = $this->getAuthorisedViewLevels();
		$query = $database->getQuery(true)
			->select([
				$database->quoteName('a.id'),
				$database->quoteName('a.uuid'),
				$database->quoteName('a.title'),
				$database->quoteName('a.alias'),
				$database->quoteName('a.description'),
                $database->quoteName('a.licence'),
                $database->quoteName('a.creator'),
                $database->quoteName('a.contributors'),
                $database->quoteName('a.recording_location'),
                $database->quoteName('a.genre_style'),
                $database->quoteName('a.creation_year'),
                $database->quoteName('a.lyrics'),
				$database->quoteName('a.original_filename'),
				$database->quoteName('a.duration_ms'),
				$database->quoteName('a.recorded_at'),
				$database->quoteName('a.recorded_date_source'),
				$database->quoteName('a.uploaded_at'),
				$database->quoteName('a.publish_up'),
				$database->quoteName('a.publish_down'),
				$database->quoteName('a.catid'),
				$database->quoteName('a.access'),
				$database->quoteName('a.language'),
				$database->quoteName('a.created_by'),
				$database->quoteName('a.state'),
				$database->quoteName('a.visibility_mode'),
				$database->quoteName('a.allow_embed'),
				$database->quoteName('u.name', 'author_name'),
				$database->quoteName('a.play_count'),
				$database->quoteName('a.download_count'),
				$database->quoteName('a.technical_metadata'),
				$database->quoteName('c.title', 'category_title'),
				$database->quoteName('c.alias', 'category_alias'),
				$database->quoteName('f.id', 'file_id'),
                $database->quoteName('f.preview_quality'),
                $database->quoteName('a.preview_status'),
				$database->quoteName('f.storage_key'),
				$database->quoteName('f.file_extension'),
				$database->quoteName('f.mime_type'),
				$database->quoteName('f.container_format'),
				$database->quoteName('f.audio_codec'),
				$database->quoteName('f.file_size'),
				$database->quoteName('f.checksum_sha256'),
				'(SELECT COUNT(*) FROM ' . $database->quoteName('#__audioarchive_ratings', 'ru') . ' WHERE ' . $database->quoteName('ru.clip_id') . ' = ' . $database->quoteName('a.id') . ' AND ' . $database->quoteName('ru.vote') . ' = 1) AS ' . $database->quoteName('rating_up'),
				'(SELECT COUNT(*) FROM ' . $database->quoteName('#__audioarchive_ratings', 'rd') . ' WHERE ' . $database->quoteName('rd.clip_id') . ' = ' . $database->quoteName('a.id') . ' AND ' . $database->quoteName('rd.vote') . ' = -1) AS ' . $database->quoteName('rating_down'),
			])
			->from($database->quoteName('#__audioarchive_clips', 'a'))
			->innerJoin(
				$database->quoteName('#__categories', 'c')
				. ' ON ' . $database->quoteName('c.id') . ' = ' . $database->quoteName('a.catid')
			)
			->innerJoin(
				$database->quoteName('#__audioarchive_files', 'f')
				. ' ON ' . $database->quoteName('f.clip_id') . ' = ' . $database->quoteName('a.id')
				. ' AND ' . $database->quoteName('f.file_role') . ' = :fileRole'
				. ' AND ' . $database->quoteName('f.is_available') . ' = :available'
			)
			->leftJoin(
				$database->quoteName('#__users', 'u')
					. ' ON ' . $database->quoteName('u.id') . ' = ' . $database->quoteName('a.created_by')
			)
			->where($database->quoteName('a.id') . ' = :id')
			->bind(':id', $id, ParameterType::INTEGER)
			->bind(':fileRole', $fileRole, ParameterType::STRING)
			->bind(':available', $available, ParameterType::INTEGER);

		$database->setQuery($query, 0, 1);
		$item = $database->loadObject();

		if (!$item || !(new \Punga\Component\Audioarchive\Administrator\Service\ClipAccessService($database, $this->user))->canView($item))
		{
			return null;
		}

		$item->tags = $withTags
			? TagDescriptionHelper::enrich(
				$database,
				(new TagsHelper())->getItemTags('com_audioarchive.clip', (int) $item->id, true)
			)
			: [];

		return $item;
	}


	/**
	 * @brief Load published clips related through shared Joomla tags.
	 *
	 * @param object $clip Current public clip including its identifier and category.
	 * @param int $limit Maximum number of related clips.
	 * @param int $minimumSharedTags Minimum number of shared tags.
	 * @param string $ranking Ranking strategy: rare_tags, shared_tags, or same_category.
	 *
	 * @return array<int, object> Related public clips.
	 */
	public function getRelatedClips(object $clip, int $limit, int $minimumSharedTags, string $ranking): array
	{
		$clipId = (int) ($clip->id ?? 0);
		$categoryId = (int) ($clip->catid ?? 0);
		$limit = max(1, min(24, $limit));
		$minimumSharedTags = max(1, min(20, $minimumSharedTags));
		$ranking = in_array($ranking, ['rare_tags', 'shared_tags', 'same_category'], true)
			? $ranking
			: 'rare_tags';

		if ($clipId <= 0)
		{
			return [];
		}

		$database = $this->database;
		$published = 1;
		$available = 1;
		$extension = 'com_audioarchive';
		$typeAlias = 'com_audioarchive.clip';
		$fileRole = 'original';
		$now = Factory::getDate()->toSql();
		$levels = $this->getAuthorisedViewLevels();
		$frequency = $database->getQuery(true)->select('COUNT(*)')
			->from($database->quoteName('#__contentitem_tag_map', 'tf'))
			->innerJoin($database->quoteName('#__audioarchive_clips', 'frequencyClip') . ' ON frequencyClip.id = tf.content_item_id')
			->where('tf.type_alias = :frequencyTypeAlias')->where('tf.tag_id = candidateMap.tag_id');
		(new \Punga\Component\Audioarchive\Administrator\Service\ClipAccessService($database, $this->user))->applyPublicVisibilityFilter($frequency, 'frequencyClip');
		$frequencyExpression = '(' . $frequency . ')';
		$query = $database->getQuery(true)
			->select([
				$database->quoteName('a.id'),
				$database->quoteName('a.uuid'),
				$database->quoteName('a.title'),
				$database->quoteName('a.alias'),
				$database->quoteName('a.duration_ms'),
				$database->quoteName('a.catid'),
				$database->quoteName('a.language'),
				$database->quoteName('c.title', 'category_title'),
				$database->quoteName('f.mime_type'),
				$database->quoteName('owner.name', 'owner_name'),
				'COUNT(DISTINCT ' . $database->quoteName('candidateMap.tag_id') . ') AS ' . $database->quoteName('shared_tag_count'),
				'SUM(1.0 / GREATEST(1, ' . $frequencyExpression . ')) AS ' . $database->quoteName('rare_tag_score'),
			])
			->from($database->quoteName('#__contentitem_tag_map', 'currentMap'))
			->innerJoin(
				$database->quoteName('#__contentitem_tag_map', 'candidateMap')
				. ' ON ' . $database->quoteName('candidateMap.tag_id') . ' = ' . $database->quoteName('currentMap.tag_id')
				. ' AND ' . $database->quoteName('candidateMap.type_alias') . ' = :candidateTypeAlias'
			)
			->innerJoin(
				$database->quoteName('#__audioarchive_clips', 'a')
				. ' ON ' . $database->quoteName('a.id') . ' = ' . $database->quoteName('candidateMap.content_item_id')
			)
			->innerJoin(
				$database->quoteName('#__categories', 'c')
				. ' ON ' . $database->quoteName('c.id') . ' = ' . $database->quoteName('a.catid')
			)
			->innerJoin(
				$database->quoteName('#__audioarchive_files', 'f')
				. ' ON ' . $database->quoteName('f.clip_id') . ' = ' . $database->quoteName('a.id')
				. ' AND ' . $database->quoteName('f.file_role') . ' = :relatedFileRole'
				. ' AND ' . $database->quoteName('f.is_available') . ' = :relatedAvailable'
			)
			->where($database->quoteName('currentMap.content_item_id') . ' = :relatedClipId')
			->where($database->quoteName('currentMap.type_alias') . ' = :currentTypeAlias')
			->where($database->quoteName('a.id') . ' <> :excludedClipId')
			->where($database->quoteName('a.state') . ' = :relatedPublished')
			->where($database->quoteName('c.published') . ' = :relatedCategoryPublished')
			->where($database->quoteName('c.extension') . ' = :relatedExtension')
			->whereIn($database->quoteName('a.access'), $levels, ParameterType::INTEGER)
			->whereIn($database->quoteName('c.access'), $levels, ParameterType::INTEGER)
			->extendWhere('AND', [$database->quoteName('a.publish_up') . ' IS NULL', $database->quoteName('a.publish_up') . ' <= :relatedPublishNow'], 'OR')
			->extendWhere('AND', [$database->quoteName('a.publish_down') . ' IS NULL', $database->quoteName('a.publish_down') . ' >= :relatedUnpublishNow'], 'OR')
			->leftJoin($database->quoteName('#__users', 'owner') . ' ON owner.id = a.created_by')
			->group([
				$database->quoteName('owner.name'),
				$database->quoteName('a.id'), $database->quoteName('a.uuid'), $database->quoteName('a.title'),
				$database->quoteName('a.alias'), $database->quoteName('a.duration_ms'), $database->quoteName('a.catid'),
				$database->quoteName('a.language'), $database->quoteName('c.title'), $database->quoteName('f.mime_type'),
			])
			->having('COUNT(DISTINCT ' . $database->quoteName('candidateMap.tag_id') . ') >= :minimumSharedTags')
			->bind(':frequencyTypeAlias', $typeAlias, ParameterType::STRING)
			->bind(':candidateTypeAlias', $typeAlias, ParameterType::STRING)
			->bind(':currentTypeAlias', $typeAlias, ParameterType::STRING)
			->bind(':relatedClipId', $clipId, ParameterType::INTEGER)
			->bind(':excludedClipId', $clipId, ParameterType::INTEGER)
			->bind(':relatedFileRole', $fileRole, ParameterType::STRING)
			->bind(':relatedAvailable', $available, ParameterType::INTEGER)
			->bind(':relatedPublished', $published, ParameterType::INTEGER)
			->bind(':relatedCategoryPublished', $published, ParameterType::INTEGER)
			->bind(':relatedExtension', $extension, ParameterType::STRING)
			->bind(':relatedPublishNow', $now, ParameterType::STRING)
			->bind(':relatedUnpublishNow', $now, ParameterType::STRING)
			->bind(':minimumSharedTags', $minimumSharedTags, ParameterType::INTEGER);

		(new \Punga\Component\Audioarchive\Administrator\Service\ClipAccessService($database, $this->user))->applyPublicVisibilityFilter($query);

		if ($ranking === 'same_category')
		{
			$query->order('CASE WHEN ' . $database->quoteName('a.catid') . ' = ' . $categoryId . ' THEN 0 ELSE 1 END ASC');
			$query->order($database->quoteName('shared_tag_count') . ' DESC');
			$query->order($database->quoteName('rare_tag_score') . ' DESC');
		}
		elseif ($ranking === 'shared_tags')
		{
			$query->order($database->quoteName('shared_tag_count') . ' DESC');
			$query->order($database->quoteName('rare_tag_score') . ' DESC');
		}
		else
		{
			$query->order($database->quoteName('rare_tag_score') . ' DESC');
			$query->order($database->quoteName('shared_tag_count') . ' DESC');
		}

		$query->order($database->quoteName('a.title') . ' ASC');
		$items = $database->setQuery($query, 0, $limit)->loadObjectList() ?: [];
		$tagsHelper = new TagsHelper();

		foreach ($items as $item)
		{
			$item->tags = TagDescriptionHelper::enrich(
				$database,
				$tagsHelper->getItemTags('com_audioarchive.clip', (int) $item->id, true)
			);
		}

		return $items;
	}

	/**
	 * @brief Load one available derived analysis for an authorised public clip.
	 *
	 * @param int $clipId Clip identifier.
	 * @param string $analysisType Stable analysis type.
	 *
	 * @return object|null Analysis record or null.
	 */
	public function getPublicAnalysis(int $clipId, string $analysisType): ?object
	{
		$analysisType = strtolower(trim($analysisType));

		if (
			$clipId <= 0
			|| !preg_match('/^[a-z0-9][a-z0-9_-]{0,31}$/', $analysisType)
			|| $this->getPublicClip($clipId, false) === null
		)
		{
			return null;
		}

		$available = 1;
		$status = 'available';
		$query = $this->database->getQuery(true)
			->select('*')
			->from($this->database->quoteName('#__audioarchive_analyses'))
			->where($this->database->quoteName('clip_id') . ' = :clipId')
			->where($this->database->quoteName('analysis_type') . ' = :analysisType')
			->where($this->database->quoteName('status') . ' = :status')
			->where($this->database->quoteName('is_available') . ' = :available')
			->bind(':clipId', $clipId, ParameterType::INTEGER)
			->bind(':analysisType', $analysisType, ParameterType::STRING)
			->bind(':status', $status, ParameterType::STRING)
			->bind(':available', $available, ParameterType::INTEGER);
		$result = $this->database->setQuery($query, 0, 1)->loadObject();

		return is_object($result) ? $result : null;
	}

	/**
	 * @brief Resolve a protected analysis file beneath the configured analysis root.
	 *
	 * @param object $analysis Analysis record with a storage key.
	 *
	 * @return string Absolute regular-file path.
	 */
	public function resolveAnalysisPath(object $analysis): string
	{
		return $this->resolveProtectedPath(
			(string) ($analysis->storage_key ?? ''),
			(string) $this->params->get('waveform_directory', 'audioarchive/waveforms')
		);
	}

    /** @brief Select the requested media role after clip access has been verified. */
    public function deliveryPath(object $clip, bool $download): string
    {
        $generatedPrimary = (int) ($clip->preview_quality ?? -1) >= 0;
        $choice = (string) $this->params->get('download_asset', 'original');
        $mp3Download = $download && (int) $this->params->get('enable_mp3_preview', 0)
            && in_array($choice, ['preview', 'prefer_preview'], true);
        if ($generatedPrimary)
        {
            $clip->original_filename = pathinfo($clip->original_filename, PATHINFO_FILENAME) . '.mp3';
        }
        elseif (!$download || $mp3Download)
        {
            $preview = $clip->preview_status === 'available'
                ? $this->database->setQuery("SELECT * FROM #__audioarchive_files WHERE file_role='preview' AND is_available=1 AND clip_id=" . (int) $clip->id)->loadObject()
                : null;
            if ($preview && (int) $preview->preview_quality >= 0 && $preview->source_sha256 === $clip->checksum_sha256)
            {
                try
                {
                    $path = $this->resolveProtectedPath($preview->storage_key, (string) $this->params->get('preview_directory', 'audioarchive/previews'));
                }
                catch (\RuntimeException $error)
                {
                    if ($mp3Download && $choice === 'preview')
                    {
                        throw new \RuntimeException('MP3 unavailable', 409, $error);
                    }
                    return $this->resolveOriginalPath($clip);
                }
                $clip->mime_type = 'audio/mpeg';
                $clip->original_filename = pathinfo($clip->original_filename, PATHINFO_FILENAME) . '.mp3';
                $clip->checksum_sha256 = $preview->checksum_sha256;
                return $path;
            }
            if ($mp3Download && $choice === 'preview')
            {
                throw new \RuntimeException('MP3 unavailable', 409);
            }
        }
        return $this->resolveOriginalPath($clip);
    }

	/**
	 * @brief Resolve the absolute original-file path without allowing an escape.
	 *
	 * @param object $clip Public clip with a storage_key field.
	 *
	 * @return string Absolute regular-file path.
	 */
	public function resolveOriginalPath(object $clip): string
	{
		$storageKey = str_replace('\\', '/', trim((string) ($clip->storage_key ?? '')));

		if ($storageKey === '' || str_contains($storageKey, "\0") || str_starts_with($storageKey, '/') || preg_match('#(^|/)\.\.(/|$)#', $storageKey))
		{
			throw new \RuntimeException('Invalid managed storage key.');
		}

		$configuredRoot = trim((string) $this->params->get('original_directory', 'audioarchive/originals'));

		if ($configuredRoot === '' || str_contains($configuredRoot, "\0"))
		{
			throw new \RuntimeException('Invalid original storage root.');
		}

		$root = $this->isAbsolutePath($configuredRoot)
			? Path::clean($configuredRoot)
			: Path::clean(JPATH_ROOT . DIRECTORY_SEPARATOR . $configuredRoot);
		$realRoot = realpath($root);

		if ($realRoot === false || !is_dir($realRoot))
		{
			throw new \RuntimeException('Original storage root is unavailable.');
		}

		$realRoot = rtrim(Path::clean($realRoot), DIRECTORY_SEPARATOR);
		$candidate = Path::clean($realRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $storageKey));
		$realPath = realpath($candidate);

		if ($realPath === false || !is_file($realPath) || is_link($candidate) || !is_readable($realPath))
		{
			throw new \RuntimeException('Original media file is unavailable.');
		}

		$realPath = Path::clean($realPath);
		$prefix = $realRoot . DIRECTORY_SEPARATOR;

		if (!str_starts_with($realPath . DIRECTORY_SEPARATOR, $prefix))
		{
			throw new \RuntimeException('Managed media path escaped its storage root.');
		}

		return $realPath;
	}

	/**
	 * @brief Resolve a protected managed key beneath one configured root.
	 *
	 * @param string $storageKey Managed storage key.
	 * @param string $configuredRoot Absolute or Joomla-root-relative storage root.
	 *
	 * @return string Absolute regular-file path.
	 */
	private function resolveProtectedPath(string $storageKey, string $configuredRoot): string
	{
		$storageKey = str_replace('\\', '/', trim($storageKey));

		if ($storageKey === '' || str_contains($storageKey, "\0") || str_starts_with($storageKey, '/') || preg_match('#(^|/)\.\.(/|$)#', $storageKey))
		{
			throw new \RuntimeException('Invalid managed storage key.');
		}

		$configuredRoot = trim($configuredRoot);

		if ($configuredRoot === '' || str_contains($configuredRoot, "\0"))
		{
			throw new \RuntimeException('Invalid managed storage root.');
		}

		$root = $this->isAbsolutePath($configuredRoot)
			? Path::clean($configuredRoot)
			: Path::clean(JPATH_ROOT . DIRECTORY_SEPARATOR . $configuredRoot);
		$realRoot = realpath($root);

		if ($realRoot === false || !is_dir($realRoot))
		{
			throw new \RuntimeException('Managed storage root is unavailable.');
		}

		$realRoot = rtrim(Path::clean($realRoot), DIRECTORY_SEPARATOR);
		$candidate = Path::clean($realRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $storageKey));
		$realPath = realpath($candidate);

		if ($realPath === false || !is_file($realPath) || is_link($candidate) || !is_readable($realPath))
		{
			throw new \RuntimeException('Managed file is unavailable.');
		}

		$realPath = Path::clean($realPath);

		if (!str_starts_with($realPath . DIRECTORY_SEPARATOR, $realRoot . DIRECTORY_SEPARATOR))
		{
			throw new \RuntimeException('Managed media path escaped its storage root.');
		}

		return $realPath;
	}

	/**
	 * @brief Increment the aggregate playback counter for one authorised clip.
	 *
	 * @param int $id Clip identifier.
	 *
	 * @return void
	 */
	public function incrementPlayCount(int $id): void
	{
		$this->incrementCounter($id, 'play_count');
	}

	/**
	 * @brief Increment the aggregate download counter for one authorised clip.
	 *
	 * @param int $id Clip identifier.
	 *
	 * @return void
	 */
	public function incrementDownloadCount(int $id): void
	{
		$this->incrementCounter($id, 'download_count');
	}

	/**
	 * @brief Increment one allow-listed aggregate counter.
	 *
	 * @param int $id Clip identifier.
	 * @param string $column Counter column.
	 *
	 * @return void
	 */
	private function incrementCounter(int $id, string $column): void
	{
		if ($id <= 0 || !in_array($column, ['play_count', 'download_count'], true))
		{
			return;
		}

		$database = $this->database;
		$query = $database->getQuery(true)
			->update($database->quoteName('#__audioarchive_clips'))
			->set(
				$database->quoteName($column)
				. ' = ' . $database->quoteName($column) . ' + 1'
			)
			->where($database->quoteName('id') . ' = :counterId')
			->bind(':counterId', $id, ParameterType::INTEGER);
		$database->setQuery($query)->execute();
	}

	/**
	 * @brief Return the component parameters.
	 *
	 * @return Registry
	 */
	public function getParams(): Registry
	{
		return $this->params;
	}

	/**
	 * @brief Return authorised access-level identifiers with a safe fallback.
	 *
	 * @return int[]
	 */
	private function getAuthorisedViewLevels(): array
	{
		$levels = array_values(array_unique(array_filter(array_map('intval', $this->user->getAuthorisedViewLevels()), static fn(int $id): bool => $id > 0)));

		return $levels !== [] ? $levels : [1];
	}

	/**
	 * @brief Exclude clips whose category has a hidden ancestor.
	 *
	 * @param object $query Joomla query object.
	 * @param string $categoryAlias Direct category table alias.
	 * @param int[] $levels Authorised access levels.
	 *
	 * @return void
	 */
	private function addAncestorCategoryRestrictions(object $query, string $categoryAlias, array $levels): void
	{
		$database = $this->database;
		$ancestorPublished = 1;
		$ancestorExtension = 'com_audioarchive';
		$ancestor = $database->getQuery(true)
			->select('1')
			->from($database->quoteName('#__categories', 'ancestor'))
			->where($database->quoteName('ancestor.extension') . ' = :ancestorExtension')
			->where($database->quoteName('ancestor.lft') . ' < ' . $database->quoteName($categoryAlias . '.lft'))
			->where($database->quoteName('ancestor.rgt') . ' > ' . $database->quoteName($categoryAlias . '.rgt'))
			->where(
				'(' . $database->quoteName('ancestor.published') . ' <> :ancestorPublished'
				. ' OR ' . $database->quoteName('ancestor.access') . ' NOT IN (' . implode(',', array_map('intval', $levels)) . '))'
			);
		$query->where('NOT EXISTS (' . $ancestor . ')')
			->bind(':ancestorExtension', $ancestorExtension, ParameterType::STRING)
			->bind(':ancestorPublished', $ancestorPublished, ParameterType::INTEGER);
	}

	/**
	 * @brief Determine whether a configured path is absolute.
	 *
	 * @param string $path Candidate path.
	 *
	 * @return bool
	 */
	private function isAbsolutePath(string $path): bool
	{
		return str_starts_with($path, '/')
			|| str_starts_with($path, '\\')
			|| (bool) preg_match('/^[A-Za-z]:[\\\\\/]/', $path);
	}
}
