// A RECORD THAT IS NO LONGER THERE — deleted, or moved out of reach, after the
// list behind it was drawn. The server answers 404 ("No movements record …");
// the person is told so in plain words, and the list is read again so the row
// leaves it, instead of a row that can never be opened.

/** Whether a failed request means the record is gone (the server's 404). */
export function isGone(err) {
  return Boolean(err && Number(err.status) === 404 && !/^Screen "/.test(String(err.message || '')))
}

/** What the person is told. */
export const GONE_TEXT = 'This record no longer exists — it may have just been deleted. The list has been refreshed.'
