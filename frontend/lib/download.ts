/** Starts a file download. The backend answers with `Content-Disposition: attachment`
 * (directly or via a presigned S3 redirect), so the page itself does not navigate. */
export function startDownload(url: string): void {
  window.location.assign(url);
}
