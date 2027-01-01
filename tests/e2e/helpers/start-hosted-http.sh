#!/usr/bin/env bash
# Conventional Apache/FPM transport for the disposable hosted browser fixtures.
set -euo pipefail
umask 077

[[ ${GITHUB_ACTIONS:-} == true && ${CI:-} == true && ${LAYERS_E2E_DISPOSABLE:-} == 1 ]]
[[ ${RUNNER_OS:-} == Linux && ${MW_SERVER:-} == http://localhost:8080 ]]
[[ ${GITHUB_SHA:-} =~ ^[a-f0-9]{40}$ ]]
[[ ${LAYERS_E2E_CORE:-} == 1.44.3 || ${LAYERS_E2E_CORE:-} == 1.47.2 ]]
[[ ${LAYERS_HOSTED_PHP_SERIES:-} == 8.2 || ${LAYERS_HOSTED_PHP_SERIES:-} == 8.3 ]]
[[ $(id -u) != 0 && $(id -un) == runner ]]
core=$(realpath "$HOME/mediawiki")
temp=$(realpath "$RUNNER_TEMP")
[[ $core == "$HOME/mediawiki" && $temp == "$RUNNER_TEMP" ]]
[[ $core =~ ^/[A-Za-z0-9_./-]+$ && $temp =~ ^/[A-Za-z0-9_./-]+$ ]]
runtime="$temp/layers-hosted-http"
mkdir -m 700 "$runtime"
user=$(id -un)
group=$(id -gn)
[[ $group =~ ^[A-Za-z0-9_-]+$ ]]
socket="$runtime/php-fpm.sock"
fpm="/usr/sbin/php-fpm$LAYERS_HOSTED_PHP_SERIES"
apache=/usr/sbin/apache2
test -x "$fpm" || { echo 'setup-php did not provide its matching PHP-FPM SAPI' >&2; exit 1; }
test -x "$apache" || { echo 'Hosted runner Apache is unavailable' >&2; exit 1; }
cli_version=$(php -r 'echo PHP_VERSION;')
fpm_version=$("$fpm" -v | awk 'NR==1 {print $2}')
[[ $cli_version == "$fpm_version" && $cli_version == "$LAYERS_HOSTED_PHP_SERIES".* ]]
test -f "/etc/php/$LAYERS_HOSTED_PHP_SERIES/fpm/php.ini"
test -z "$(ss -ltnH 'sport = :8080')"
test -f "$core/extensions/Layers/extension.json"
grep -Fxq "event_commit=$GITHUB_SHA" "$temp/layers-e2e-runtime.txt"

cat > "$runtime/apache.conf" <<EOF
ServerRoot "/etc/apache2"
DefaultRuntimeDir "$runtime"
PidFile "$runtime/apache.pid"
Listen 127.0.0.1:8080
Listen [::1]:8080
ServerName localhost:8080
LoadModule mpm_event_module /usr/lib/apache2/modules/mod_mpm_event.so
LoadModule authz_core_module /usr/lib/apache2/modules/mod_authz_core.so
LoadModule authz_host_module /usr/lib/apache2/modules/mod_authz_host.so
LoadModule dir_module /usr/lib/apache2/modules/mod_dir.so
LoadModule mime_module /usr/lib/apache2/modules/mod_mime.so
LoadModule proxy_module /usr/lib/apache2/modules/mod_proxy.so
LoadModule proxy_fcgi_module /usr/lib/apache2/modules/mod_proxy_fcgi.so
LoadModule headers_module /usr/lib/apache2/modules/mod_headers.so
User $user
Group $group
ErrorLog "$temp/layers-apache-error.log"
LogLevel warn
CustomLog "$temp/layers-server.log" "[%>s]: %m %U"
TypesConfig /etc/mime.types
ServerTokens Prod
ServerSignature Off
ProxyRequests Off
DocumentRoot "$core"
<Directory "/">
    AllowOverride None
    Require all denied
</Directory>
<Directory "$core">
    Options FollowSymLinks
    AllowOverride None
    Require local
    DirectoryIndex index.php
    AcceptPathInfo On
</Directory>
<FilesMatch "(?i)\.(?:php[0-9]?|phar|phtml)$">
    Require all denied
</FilesMatch>
<LocationMatch "^/(?:(?:layers_m4_mig[a-z0-9]+_(?:shown|bare|migration)[0-9]+_[a-z0-9]+|layers_m4_(?:history_(?:migrated|shared|copy)|scoped|cargo|search)_[a-z0-9_]+|layers_m44_(?:native|rate|archive|both|cargoonly)_[a-z0-9_]+|layers_e2e_(?:legacy|a11y_pre|a11y_post)_[a-z0-9_]+)/)?(?:index|api|load|rest|thumb|img_auth|opensearch_desc)\.php(?:/.*)?$">
    Require local
    SetHandler "proxy:unix:$socket|fcgi://localhost/"
</LocationMatch>
<LocationMatch "^/layers-hosted-http-health\.php$">
    Require local
    SetHandler "proxy:unix:$socket|fcgi://localhost/"
</LocationMatch>
<LocationMatch "(?:^|/)\.">
    Require all denied
</LocationMatch>
Header always set X-Content-Type-Options nosniff
EOF

cat > "$runtime/fpm.conf" <<EOF
[global]
pid = $runtime/fpm.pid
error_log = $temp/layers-fpm.log
log_level = notice
daemonize = yes

[layers-hosted]
user = $user
group = $group
listen = $socket
listen.mode = 0600
pm = dynamic
pm.max_children = 4
pm.start_servers = 2
pm.min_spare_servers = 1
pm.max_spare_servers = 3
clear_env = yes
env[LAYERS_HOSTED_TRANSPORT] = apache-fpm
env[PATH] = /usr/local/bin:/usr/bin:/bin
env[HOME] = $HOME
catch_workers_output = yes
decorate_workers_output = no
security.limit_extensions = .php
php_admin_flag[display_errors] = off
php_admin_flag[log_errors] = on
php_admin_value[error_log] = $temp/layers-php-worker.log
php_admin_value[opcache.validate_timestamps] = 1
php_admin_value[opcache.revalidate_freq] = 0
EOF

# Both daemons run as the existing unprivileged runner. Their exact private
# configurations are validated before the public test listener starts.
"$apache" -t -f "$runtime/apache.conf" > "$runtime/apache-syntax.log" 2>&1 ||
    { echo 'Apache configuration validation failed' >&2; exit 1; }
"$fpm" -t -y "$runtime/fpm.conf" > "$runtime/fpm-syntax.log" 2>&1 ||
    { echo 'PHP-FPM configuration validation failed' >&2; exit 1; }
printf 'Apache and PHP-FPM configuration syntax passed.\n'

# Use only harmless, short-lived synthetic probes. The ordinary HTTP health
# request never reads settings, cookies, credentials or other private files.
probe="$core/layers-hosted-http-health.php"
denied="$core/layers-hosted-denied-health.php"
test ! -e "$probe" && test ! -e "$denied"
trap 'rm -f -- "$probe" "$denied"' EXIT
(
    set -o noclobber
    cat > "$probe" <<'PHP'
<?php
header( 'Content-Type: application/json' );
echo json_encode( [
    'sapi' => PHP_SAPI, 'version' => PHP_VERSION,
    'uid' => posix_geteuid(), 'transport' => getenv( 'LAYERS_HOSTED_TRANSPORT' ),
    'extensions' => array_values( array_filter(
        [ 'mbstring', 'intl', 'mysqli', 'pdo_mysql', 'sqlite3', 'pdo_sqlite', 'gd', 'xml', 'fileinfo', 'session' ],
        'extension_loaded'
    ) )
] );
PHP
    printf '%s\n' '<?php echo "harmless hosted fixture marker";' > "$denied"
)

"$fpm" -y "$runtime/fpm.conf" > "$runtime/fpm-start.log" 2>&1 ||
    { echo 'PHP-FPM start failed' >&2; exit 1; }
"$apache" -k start -f "$runtime/apache.conf" > "$runtime/apache-start.log" 2>&1 ||
    { echo 'Apache start failed' >&2; exit 1; }
test -S "$socket"
[[ $(stat -c '%u:%a' "$socket") == "$(id -u):600" ]]
for pidfile in "$runtime/fpm.pid" "$runtime/apache.pid"; do
    read -r pid < "$pidfile"
    [[ $pid =~ ^[0-9]+$ && $(ps -o uid= -p "$pid" | tr -d ' ') == "$(id -u)" ]]
    kill -0 "$pid"
done
mapfile -t endpoints < <(ss -ltnH 'sport = :8080' | awk '{print $4}')
[[ ${#endpoints[@]} == 2 ]]
printf '%s\n' "${endpoints[@]}" | grep -Fxq '127.0.0.1:8080'
printf '%s\n' "${endpoints[@]}" | grep -Fxq '[::1]:8080'

healthy=0
for attempt in $(seq 1 30); do
    if curl -4 --noproxy localhost --fail --silent --max-time 5 \
        --output "$runtime/health.json" "$MW_SERVER/layers-hosted-http-health.php"; then
        healthy=1
        break
    fi
    sleep 1
done
[[ $healthy == 1 ]]
curl -6 --noproxy localhost --fail --silent --max-time 5 \
    --output "$runtime/health-v6.json" "$MW_SERVER/layers-hosted-http-health.php"
cmp "$runtime/health.json" "$runtime/health-v6.json"
[[ $(curl --noproxy localhost --silent --max-time 5 --output /dev/null --write-out '%{http_code}' \
    "$MW_SERVER/layers-hosted-denied-health.php") == 403 ]]
curl --noproxy localhost --fail --silent --max-time 10 --output "$runtime/siteinfo.json" \
    "$MW_SERVER/api.php?action=query&meta=siteinfo&siprop=general%7Cextensions&format=json&formatversion=2"
curl --noproxy localhost --fail --silent --max-time 10 --output /dev/null "$MW_SERVER/"
curl --noproxy localhost --fail --silent --max-time 10 --output /dev/null \
    "$MW_SERVER/index.php?title=Special:Version"
node - "$runtime" "$cli_version" "$(id -u)" <<'NODE'
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const [runtime, version, uid] = process.argv.slice(2);
const read = name => JSON.parse(fs.readFileSync(path.join(runtime, name), 'utf8'));
assert.deepEqual(read('health.json'), {
  sapi: 'fpm-fcgi', version, uid: Number(uid), transport: 'apache-fpm',
  extensions: ['mbstring', 'intl', 'mysqli', 'pdo_mysql', 'sqlite3', 'pdo_sqlite', 'gd', 'xml', 'fileinfo', 'session']
});
const site = read('siteinfo.json').query;
assert.equal(site.general.wikiid, 'mediawiki');
assert.equal(site.general.scriptpath, '');
assert.equal(site.general.server, 'http://localhost:8080');
assert.equal(site.general.generator, 'MediaWiki ' + process.env.LAYERS_E2E_CORE);
assert(site.extensions.some(ext => ext.name === 'Layers'));
assert(site.extensions.some(ext => ext.name === 'PDF Handler'));
NODE
printf 'hosted_http=Apache/PHP-FPM\nhosted_fpm_version=%s\nhosted_fpm_uid=%s\n' \
    "$cli_version" "$(id -u)" >> "$temp/layers-e2e-runtime.txt"
printf 'Verified native Apache/PHP-FPM listener, matched PHP, worker UID, loopback endpoints and MediaWiki root.\n'
