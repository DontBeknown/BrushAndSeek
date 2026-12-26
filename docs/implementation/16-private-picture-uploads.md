# 16 Private picture uploads

Branch: `feat/16-private-picture-uploads`, based on `ec76274`; prerequisite [03 Preset selection](03-preset-selection.md). The containing commit identifies the revision. Uploads remain **disabled by default** (`UPLOADS_ENABLED=false`); staging decoder resource limits have not been qualified.

The picker can prepare one image at a time using native browser bitmap/canvas APIs, preserve aspect ratio without upscaling, cap either edge at 1600 pixels and target 500 KB WebP. The server enforces the 1 MiB streaming cap, rejects metadata/animation/unknown chunks/trailing container data and validates dimensions before a full still-image decode using pinned Apache-2.0 [@jsquash/webp 1.5.0](https://github.com/jamsinclair/jSquash/tree/main/packages/webp). One decode per room is allowed. Byte/dimension/concurrency bounds are enforced locally; adversarial CPU/memory behavior still needs staging measurement before enabling uploads.

Decode runs outside the serialized room event gate so disconnects, picker transfer and deadlines continue. Authorization and Match/phase/slot permissions are checked again before atomic metadata/byte replacement. Failure preserves the prior picture. Upload bytes live separately in SQLite under Match/slot/version; Match checkpoints hold only scoped metadata. Reads require the room guest session, allow picker previews in selection and assigned players from Hiding through Reveal, return identical private/no-store/nosniff WebP bytes and deny completed/abandoned Matches. Replacement/clear/end cleanup is transactional, scoped by Match and version, and stale saves cannot delete a rematch's pictures.

The existing GameClient pending/reconnect path handles both preset and binary saves. Preparation is cancelled logically if selection changes. Bitmaps close after encoding; no local object URLs are created. The sharing warning states that recipients can retain copies. The Sketchbook gallery, paper, typography and existing scene captions remain in use; inspected desktop and portrait captures exposed a low-contrast native select and hidden caption, both corrected. Captures: `test-results/ticket-16/upload-{1366,375}.png`.

Fixture: synthetic 32 × 24 solid-color WebP (38 bytes), controlled Worker time 1910000000000 ms; role assignments discovered from committed state. Protocol tests reject unscoped URLs and invalid upload dimensions. Actual Worker WASM tests cover successful decode, truncated/metadata/animation/oversized containers, private reads, same bytes during play, default-off gate, concurrent work, picker transfer during a held upload, completion/abandonment and old-Match cleanup after rematch. Browser fixtures use native compression and mock HTTP/socket responses for deterministic picker previews.

| Check | Result |
| --- | --- |
| Dependency install | Pinned decoder; zero audit vulnerabilities |
| Unit | 249 passed across 41 files |
| Worker | 113 passed across 14 files |
| Lint / typecheck | Passed |
| Browser | 91 passed (8.3 minutes); five picker cases passed again after preview stability fix |
| Build | Passed; browser bundle and Worker deployment dry run |
| Links | 187 valid file/heading links |

Deploy the web client and Worker together before enabling the new upload Picture variant. For rollback, disable new uploads and drain active upload Matches before returning to a pre-16 Worker/client.

No staging, load or physical-device run was performed. Presets remain the only enabled production path until measured decoder budgets pass. No cap promotion or deployment is claimed.
