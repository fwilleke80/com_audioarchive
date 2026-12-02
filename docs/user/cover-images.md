# Cover images

Drop a JPEG, PNG or WebP image onto the clip editor’s artwork area, or activate it to choose a file. The × in the upper-right corner stages removal. Save or Save & Close applies the change. Cancel preserves the saved artwork. After a failed submission, choose the file again.

Account playlists use the same pending workflow. Choose a file or mark **Remove cover**, then use the Playlists page's **Save** button to commit names, clip contents and covers together. **Cancel** discards all pending playlist edits. **Undo cover change** affects only the selected playlist's cover. Switching playlists retains pending selections; new playlists can have a cover in their first save. Failed saves preserve the pending selection for retry. Guest browser playlists do not support covers.

Enable clip artwork under **Players → Bottom player** to show the selected clip’s cover in the bottom player. The clip’s viewing permissions apply to its artwork.

Limits: 2 MiB per image, at most 4096 pixels per side and 8,388,608 pixels total. File content is checked server-side; SVG, GIF and other formats are rejected. Covers count toward the entity owner's storage quota. Replacing a cover releases the old image; deleting the clip or playlist permanently removes its cover. Trash retains it.

Images are held privately in the database and included in Audio Archive backup/restore. Artwork delivery is disabled by default. Playlist share/export links do not include the artwork. Database backups also retain covers. The uploader must have permission to edit the clip or own the account playlist.

