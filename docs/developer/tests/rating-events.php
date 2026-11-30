<?php
/** @brief Exercise the production rating endpoint with isolated Joomla/service fixtures. */
namespace Joomla\CMS\MVC\Controller
{
	class BaseController {}
}
namespace Joomla\CMS\Event
{
	class GenericEvent
	{
		public function __construct(public string $name, public array $arguments) {}
	}
}
namespace Joomla\CMS\Component
{
	class ComponentHelper
	{
		public static function getParams(string $name): object
		{
			return (object) [];
		}
	}
}
namespace Joomla\CMS\Session
{
	class Session
	{
		public static function checkToken(string $method): bool
		{
			return $GLOBALS['scenario'] !== 'csrf';
		}
	}
}
namespace Joomla\Database
{
	interface DatabaseInterface {}
}
namespace Joomla\CMS
{
	class Factory
	{
		public static function getApplication(): object
		{
			return $GLOBALS['app'];
		}
		public static function getContainer(): object
		{
			return new class
			{
				public function get(string $name): object
				{
					return (object) [];
				}
			};
		}
	}
}
namespace Punga\Component\Audioarchive\Site\Service
{
	class PublicMediaService
	{
		public function __construct(...$arguments) {}
		public function getPublicClip(int $id, bool $unused): ?object
		{
			return $GLOBALS['scenario'] === 'inaccessible' ? null : (object) ['id' => $id, 'title' => 'Test clip'];
		}
	}
	class RatingService
	{
		public function __construct(...$arguments) {}
		public function storeVote(int $id, string $clientId, int $vote): array
		{
			if ($GLOBALS['scenario'] === 'failed')
			{
				throw new \RuntimeException('Rejected vote');
			}
			$GLOBALS['committed'] = true;
			return ['vote' => $vote];
		}
		public function synchronise(string $clientId, array $ids): array
		{
			return ['ratings' => []];
		}
	}
}
namespace
{
	define('_JEXEC', 1);
	$scenario = $argv[1] ?? 'like';
	$events = [];
	$committed = false;
	$_SERVER['REQUEST_METHOD'] = $scenario === 'get' ? 'GET' : 'POST';
	$values = ['id' => 12, 'vote' => str_contains($scenario, 'dislike') ? -1 : 1];
	if (str_contains($scenario, 'remove'))
	{
		$values['button_vote'] = $values['vote'];
		$values['vote'] = 0;
	}
	if ($scenario === 'sync')
	{
		$values['operation'] = 'sync';
	}
	$app = new class($values)
	{
		private object $input;
		public function __construct(array $values)
		{
			$this->input = new class($values)
			{
				public object $post;
				public function __construct(private array $values)
				{
					$this->post = $this;
				}
				public function getInt(string $key, int $default = 0): int
				{
					return (int) ($this->values[$key] ?? $default);
				}
				public function getString(string $key, string $default = ''): string
				{
					return (string) ($this->values[$key] ?? $default);
				}
				public function getCmd(string $key, string $default = ''): string
				{
					return $this->getString($key, $default);
				}
			};
		}
		public function getInput(): object
		{
			return $this->input;
		}
		public function getIdentity(): object
		{
			return (object) [];
		}
		public function getDispatcher(): object
		{
			return $this;
		}
		public function dispatch(string $name, object $event): void
		{
			if (!$GLOBALS['committed'])
			{
				throw new \LogicException('Event before commit');
			}
			$args = $event->arguments;
			unset($args['subject']);
			$GLOBALS['events'][] = ['name' => $name, 'payload' => $args];
			if ($GLOBALS['scenario'] === 'listener-failure')
			{
				throw new \RuntimeException('Optional listener failed');
			}
		}
		public function close(): never
		{
			echo "\n" . json_encode(['status' => http_response_code(), 'events' => $GLOBALS['events']]);
			exit;
		}
	};
	require __DIR__ . '/../../../pkg_audioarchive/com_audioarchive/site/src/Controller/RatingController.php';
	(new Punga\Component\Audioarchive\Site\Controller\RatingController())->vote();
}
