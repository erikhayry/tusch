// What the last import did, over the comics: why a file was refused, or what a backup brought.
import type { ImportFailureReason } from '#lib/features/comics/contracts/comic-file.ts';
import type { RestoredBackup } from '#lib/features/comics/contracts/library-backup.ts';
import { m } from '#lib/paraglide/messages.js';
import { LibraryDef, type LibraryModel } from './model';
import styles from '../library.module.css';

/** Each refusal in its own words, with what to do next. */
const IMPORT_FAILURES = {
	notComicFile: () => m.importNotComicFile(),
	damaged: () => m.importDamagedFile(),
	newerVersion: () => m.importNewerVersion(),
	noStorage: () => m.importNoStorage(),
} satisfies Record<ImportFailureReason, () => string>;

/** What came in, for the status line. */
const broughtIn = ({ added, had, damaged, full }: RestoredBackup) => {
	if (added > 0) {
		return added === 1 ? m.comicsAddedOne() : m.comicsAddedMany({ count: added });
	}
	return had > 0 && damaged === 0 && !full ? m.backupHadAll() : '';
};

/** What didn't come in, each in its own words. */
const leftOut = ({ damaged, full }: RestoredBackup) => [
	...(damaged === 0
		? []
		: [damaged === 1 ? m.backupDamagedOne() : m.backupDamagedMany({ count: damaged })]),
	...(full ? [m.backupNoStorage()] : []),
];

export const importNotices = LibraryDef.fragment(
	(h, { importing, importError, restored }: LibraryModel) => {
		const alerts = [
			...(importError === null ? [] : [IMPORT_FAILURES[importError]()]),
			...(restored === null ? [] : leftOut(restored)),
		];
		const result = restored === null ? '' : broughtIn(restored);
		return [
			...alerts.map((alert) =>
				h.p.key(alert).class(styles.alert).attr('role', 'alert').children(alert),
			),
			// One live region: hidden while it only says a file is being read.
			h.p
				.key('import-status')
				.class(result === '' ? styles.visuallyHidden : styles.notice)
				.attr('role', 'status')
				.children(importing ? m.importing() : result),
		];
	},
);
