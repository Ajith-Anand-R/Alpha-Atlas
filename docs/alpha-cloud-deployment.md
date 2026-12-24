# Alpha Atlas on Alpha Cloud

Alpha Atlas runs as a single Axum/Tokio process on the ARM64 Termux host. Alpha Cloud Apps lists it as **Alpha Atlas** with ID **alpha-atlas**. The manager uses its existing **script** runtime to launch the executable. Atlas uses loopback port 9101 for local management and a separate LAN HTTPS listener for workspace sync. The host directory is **~/cloudhub/data/hosted_apps/alpha-atlas**.

## Build and deploy

From the Atlas repository on Windows, with the Android ARM64 Rust target and NDK installed:

    cargo nextest run --workspace
    ./scripts/build-atlas-server.ps1
    ./scripts/deploy-atlas.ps1

The deployment script performs initial activation. It uses the existing SSH key and known host key, verifies the uploaded binary checksum, imports both JSON exports, takes a consistent SQLite backup, then starts the app and records its PID in the Alpha Cloud registry. It removes the staged exports after activation.

Build again and run **./scripts/deploy-atlas.ps1 -Update** to upgrade a running instance. The script verifies the executable, takes a pre-upgrade backup, switches the symlink, and checks the new process. It attempts to restart the previous version if activation fails.

For a manual upgrade, upload the new executable to a new file under **releases/**, verify its SHA-256 on the host, and make it executable. Create a backup using the current executable before stopping Atlas in Apps & Logs. In the Atlas directory, create a temporary symlink with the command below and replace the active symlink.

    ln -s releases/NEW_CHECKSUM current.next
    mv -Tf current.next current

Start Atlas in Apps & Logs and check its health and authenticated API. To roll back an application build, stop Atlas, point the symlink at the prior release using the same procedure, and start it. Restore the pre-upgrade backup if a migration changed the database incompatibly.

## Access and health

    ssh -i ~/.ssh/cloudhub_ed25519 -p 8022 -N -L 127.0.0.1:9101:127.0.0.1:9101 u0_a218@192.168.29.30

Open **http://127.0.0.1:9101/health** to check liveness. Private routes are **/api/v1/leetcode/summary** and **/api/v1/leetcode/profile**. Both require an active, per-device Atlas bearer credential. Keep it out of shell history and logs. The current Alpha Cloud hosted-app proxy strips the Atlas bearer header. Use the Atlas LAN HTTPS endpoint or an SSH forward for private API access.

The worker fetches public profile data and the provider's recent accepted submissions daily after a successful request. Full history comes from the local export. For a manual historical update, run the following from the Atlas host directory.

    ./current import /private/path/to/export.json

## Backup and restore

From the Atlas host directory:

    umask 077
    ./current backup "backups/atlas-$(date -u +%Y%m%dT%H%M%SZ).sqlite3"
    sqlite3 -readonly backups/initial.sqlite3 'PRAGMA integrity_check;'

The backup command takes a consistent SQLite snapshot with VACUUM INTO and verifies the result. To test a restore while Atlas is running, copy the backup to a new private path and run the summary command against that copy.

    ATLAS_DB=/private/path/to/test.sqlite3 ./current summary

For a live restore, stop Atlas in Apps & Logs and confirm port 9101 is closed. Copy a verified backup to a temporary file under **data/**. Move the current database and any WAL/SHM sidecars together into a separate recovery directory before moving the temporary file to **data/atlas.db**. Start Atlas and check both API endpoints. Keep the recovery copy until the restored data is verified.

## Client builds

From **apps/desktop**, build the desktop application:

    npm run build
    npm run tauri -- build

From the repository root, build Android using the wrapper that installs the native permission request and backup exclusions:

    ./scripts/build-atlas-android.ps1 -Debug

In Today → Activity, choose **Import history** to load a LeetCode export on the current device. The local SQLite copy supports offline viewing. Cloud and device histories currently update independently.

## Pair a Windows or Android device

Workspace sync uses a separate TLS listener on the Redmi LAN address, **https://192.168.29.30:9443**. The app trusts only the Atlas CA supplied in its pairing file and checks the certificate's IP address. The loopback listener on port 9101 continues to support Alpha Cloud's process manager and SSH administration. The LAN listener uses the certificate in **config/lan.crt** and key in **config/lan.key**. The bound address is configurable with **ATLAS_TLS_ADDR**. The certificate must contain the address clients use.

Issue a separate credential for each device from a trusted computer that can SSH to the host. Keep the resulting files private. The CLI prints only the output file path, and the server stores the credential hash with its assigned device ID and expiration.

    ./scripts/new-atlas-device-pairing.ps1 -Label Windows
    ./scripts/new-atlas-device-pairing.ps1 -Label Android

On the host, revoke a device using the ID in its pairing file:

    cd ~/cloudhub/data/hosted_apps/alpha-atlas
    ./current list-devices
    ./current revoke-device DEVICE_ID

The old shared token cannot authorize the current API. Import a new file on each client after upgrading. Issued credentials expire after 365 days. To renew, issue and import a replacement and revoke the previous device ID. Keep the device ID when removing temporary transfer copies.

In the native app, open **Settings → Runtime & Synchronization → Import pairing**. Use **Sync now** on the device with the workspace you want to publish first. On another device, use **Join cloud workspace**. Atlas keeps a local recovery copy before applying a different cloud workspace. Remove transfer copies of the pairing file when finished. Both devices keep their pairing in app-local storage.

On Android 17, allow local-network access when the app first requests it. If the permission was denied, open the Android app permissions for Alpha Atlas and enable local-network access. If pairing still cannot reach Alpha Cloud after the grant, force-stop and reopen Alpha Atlas.

After joining, Atlas checks for changes on startup, on reconnect, and every minute while the app is open. Edits persist locally when offline. Independent edits merge using the last common snapshot. If two devices change the same value differently, Atlas keeps the local edit and reports the field when you select **Sync now**. **Join cloud workspace** can restore the cloud version after making another recovery copy. Resume Vault metadata participates in workspace merges. Imported file bytes synchronize by BLAKE3 digest and a device verifies them before attaching a local copy. Absolute local file paths, device identity, endpoint settings and local LeetCode imports stay on their respective devices. The server keeps immutable file content under a 256 MiB total quota with a 25 MiB file limit.

The authenticated endpoint **/api/v1/career/resources** provides TCS and Zoho source records. Each record includes its source URL and distinguishes official material from a candidate report.

## Scheduled backups and boot recovery

When the server has a **backups/** directory, it makes and verifies one daily SQLite snapshot using the Asia/Kolkata date. It checks hourly while Atlas is running and keeps the latest 14 calendar days of daily snapshots. Manual and pre-upgrade snapshots are retained separately.

On the Redmi, **~/.termux/boot/start-alpha-atlas.sh** starts the registered Atlas release when Termux:Boot runs. It respects a previous stop from Apps & Logs and skips startup if Atlas is healthy. The hook requires the LAN address in the TLS certificate to be available. The Alpha Cloud boot script remains independent.

## Release signing and API documentation

Build the Windows executable from **apps/desktop** with **npm run tauri -- build --no-bundle**. Build the Android release APK from the repository root with **./scripts/build-atlas-android.ps1**. Run the signing script after both builds finish.

    ./scripts/sign-atlas-release.ps1
    ./scripts/deploy-atlas-clients.ps1

The default Windows signer is the private **Alpha Atlas Personal Release** Authenticode certificate in the maintainer's certificate store. It has no public trust chain. The default Android signer is the existing debug keystore so the installed development package can be upgraded without replacing its data. Use an explicitly managed Android signing key via the script parameters for a separately provisioned distribution. Changing Android signing identity requires a compatible migration plan for devices already using the debug signer.

The deployment script checks SHA-256 on the server before activating a private release directory. The server exposes **/api/v1/openapi.json**. Authenticated study routes provide the current plan and due queue, revision-checked plan regeneration, interval previews, and review updates. Server-submitted reviews are logged transactionally and available from the card's history route. Native clients keep working from their local study engine while offline and synchronize the resulting workspace state.
