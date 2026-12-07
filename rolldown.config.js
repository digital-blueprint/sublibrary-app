import url from 'node:url';
import process from 'node:process';
import {globSync} from 'node:fs';
import serve from 'rollup-plugin-serve';
import license from 'rollup-plugin-license';
import emitEJS from 'rollup-plugin-emit-ejs';
import {
    getPackagePath,
    getBuildInfo,
    getDistPath,
    assetPlugin,
    getPort,
    getResolveModules,
} from '@dbp-toolkit/dev-utils';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const pkg = require('./package.json');
const appEnv = typeof process.env.APP_ENV !== 'undefined' ? process.env.APP_ENV : 'local';
const watch = process.env.ROLLUP_WATCH === 'true';
const buildFull = (!watch && appEnv !== 'test') || process.env.FORCE_FULL !== undefined;
const watchEnv = appEnv === 'local' ? '' : appEnv === 'localCustom' ? '-custom' : `-${appEnv}`;
const buildSubdir = appEnv === 'test' ? 'test' : `watch${watchEnv}`;
const distDir = watch || appEnv === 'test' ? `build/${buildSubdir}` : 'dist';
let transform = buildFull;
let checkLicenses = buildFull;
let treeshake = buildFull;

// if true, app assets and configs are whitelabel
let whitelabel;
// path to non whitelabel assets and configs
let customAssetsPath;
// development path
let devPath = 'assets_custom/dbp-sublibrary/assets/';
// deployment path
let deploymentPath = '../';

// set whitelabel bool according to used environment
if (
    (appEnv.length > 6 && appEnv.substring(appEnv.length - 6) == 'Custom') ||
    appEnv == 'production' ||
    appEnv == 'staging'
) {
    whitelabel = false;
} else {
    whitelabel = true;
}

// load devconfig for local development if present
let devConfig;
try {
    console.log('Loading ' + './' + devPath + 'app.config.json ...');
    devConfig = require('./' + devPath + 'app.config.json');
    customAssetsPath = devPath;
} catch (e) {
    if (e.code == 'MODULE_NOT_FOUND') {
        console.warn('no dev-config found, try deployment config instead ...');

        // load devconfig for deployment if present
        try {
            console.log('Loading ' + './' + deploymentPath + 'app.config.json ...');
            devConfig = require('./' + deploymentPath + 'app.config.json');
            customAssetsPath = deploymentPath;
        } catch (e) {
            if (e.code == 'MODULE_NOT_FOUND') {
                console.warn('no dev-config found, use default whitelabel config instead ...');
                devConfig = require('./app.config.json');
                customAssetsPath = devPath;
            } else {
                throw e;
            }
        }
    } else {
        throw e;
    }
}

console.log('APP_ENV: ' + appEnv);

let config;
if (devConfig != undefined && appEnv in devConfig) {
    config = devConfig[appEnv];
} else if (appEnv === 'test') {
    config = {
        basePath: '/',
        entryPointURL: 'https://test',
        keyCloakBaseURL: 'https://test',
        keyCloakRealm: '',
        keyCloakClientId: '',
        matomoUrl: '',
        matomoSiteId: -1,
    };
} else {
    console.error(
        `Unknown build environment: '${appEnv}', use one of '${Object.keys(devConfig).join(',')}'`,
    );
    process.exit(1);
}

if (watch) {
    config.basePath = `/${buildSubdir}/`;
}

function getOrigin(url) {
    if (url) return new URL(url).origin;
    return '';
}

config.CSP = `default-src 'self' 'unsafe-inline' \
${getOrigin(config.matomoUrl)} ${getOrigin(config.keyCloakBaseURL)} ${getOrigin(
    config.entryPointURL,
)}; img-src * blob: data:`;

export default (async () => {
    let privatePath = await getDistPath(pkg.name);
    return {
        transform: {
            target: transform ? ['chrome106', 'firefox110', 'safari16'] : 'esnext',
        },
        input:
            appEnv != 'test'
                ? !whitelabel
                    ? [
                          'src/dbp-sublibrary.js',
                          'src/dbp-sublibrary-book-list.js',
                          'src/dbp-sublibrary-budget.js',
                          'src/dbp-sublibrary-create-loan.js',
                          'src/dbp-sublibrary-loan-list.js',
                          'src/dbp-sublibrary-order-list.js',
                          'src/dbp-sublibrary-renew-loan.js',
                          'src/dbp-sublibrary-return-book.js',
                          'src/dbp-sublibrary-shelving.js',
                          await getPackagePath('@tugraz/web-components', 'src/logo.js'),
                      ]
                    : [
                          'src/dbp-sublibrary.js',
                          'src/dbp-sublibrary-book-list.js',
                          'src/dbp-sublibrary-budget.js',
                          'src/dbp-sublibrary-create-loan.js',
                          'src/dbp-sublibrary-loan-list.js',
                          'src/dbp-sublibrary-order-list.js',
                          'src/dbp-sublibrary-renew-loan.js',
                          'src/dbp-sublibrary-return-book.js',
                          'src/dbp-sublibrary-shelving.js',
                      ]
                : globSync('test/**/*.js'),
        output: {
            dir: distDir,
            entryFileNames: '[name].js',
            chunkFileNames: 'shared/[name].[hash].js',
            format: 'esm',
            sourcemap: true,
            minify: buildFull,
            cleanDir: true,
        },
        resolve: {
            modules: getResolveModules(),
        },
        treeshake: treeshake,
        moduleTypes: {
            '.css': 'js', // work around rolldown handling the CSS import before the URL plugin can
        },
        plugins: [
            whitelabel &&
                emitEJS({
                    src: 'assets',
                    include: ['**/*.ejs', '**/.*.ejs'],
                    data: {
                        getUrl: (p) => {
                            return url.resolve(config.basePath, p);
                        },
                        getPrivateUrl: (p) => {
                            return url.resolve(`${config.basePath}${privatePath}/`, p);
                        },
                        name: pkg.internalName,
                        entryPointURL: config.entryPointURL,
                        keyCloakBaseURL: config.keyCloakBaseURL,
                        keyCloakRealm: config.keyCloakRealm,
                        keyCloakClientId: config.keyCloakClientId,
                        matomoSiteId: config.matomoSiteId,
                        matomoUrl: config.matomoUrl,
                        CSP: config.CSP,
                        buildInfo: getBuildInfo(appEnv),
                        shortName: config.shortName,
                    },
                }),
            !whitelabel &&
                emitEJS({
                    src: customAssetsPath,
                    include: ['**/*.ejs', '**/.*.ejs'],
                    data: {
                        getUrl: (p) => {
                            return url.resolve(config.basePath, p);
                        },
                        getPrivateUrl: (p) => {
                            return url.resolve(`${config.basePath}${privatePath}/`, p);
                        },
                        name: pkg.internalName,
                        entryPointURL: config.entryPointURL,
                        keyCloakBaseURL: config.keyCloakBaseURL,
                        keyCloakRealm: config.keyCloakRealm,
                        keyCloakClientId: config.keyCloakClientId,
                        matomoSiteId: config.matomoSiteId,
                        matomoUrl: config.matomoUrl,
                        CSP: config.CSP,
                        buildInfo: getBuildInfo(appEnv),
                        shortName: config.shortName,
                    },
                }),
            checkLicenses &&
                license({
                    banner: {
                        commentStyle: 'ignored',
                        content: `
License: <%= pkg.license %>
Dependencies:
<% _.forEach(dependencies, function (dependency) { if (dependency.name) { %>
<%= dependency.name %>: <%= dependency.license %><% }}) %>
`,
                    },
                    thirdParty: {
                        allow(dependency) {
                            let licenses = [
                                'LGPL-2.1-or-later',
                                'MIT',
                                'BSD-3-Clause',
                                'Apache-2.0',
                                'BSD',
                                '(MIT OR GPL-3.0-or-later)',
                                '(MIT)',
                                'ISC',
                            ];
                            if (!licenses.includes(dependency.license)) {
                                throw new Error(
                                    `Unknown license for ${dependency.name}: ${dependency.license}`,
                                );
                            }
                            return true;
                        },
                    },
                }),
            whitelabel &&
                (await assetPlugin(pkg.name, distDir, {
                    copyTargets: [
                        {src: 'assets/silent-check-sso.html', dest: distDir},
                        {
                            src: 'assets/htaccess-shared',
                            dest: distDir + '/shared/',
                            rename: '.htaccess',
                        },
                        {src: 'assets/*.css', dest: distDir + '/' + privatePath},
                        {src: 'assets/*.svg', dest: distDir + '/' + privatePath},
                        {
                            src: 'assets/icon/*',
                            dest: distDir + '/' + (await getDistPath(pkg.name, 'icon')),
                        },
                        {
                            src: 'assets/site.webmanifest',
                            dest: distDir,
                            rename: pkg.internalName + '.webmanifest',
                        },
                        {src: 'assets/*.metadata.json', dest: distDir},
                        {
                            src: await getPackagePath('@fontsource/nunito-sans', '.'),
                            dest: distDir + '/' + (await getDistPath(pkg.name, 'fonts')),
                            rename: 'nunito-sans',
                        },
                        {
                            src: await getPackagePath('@dbp-toolkit/common', 'src/spinner.js'),
                            dest: distDir + '/' + privatePath,
                        },
                        {
                            src: await getPackagePath(
                                '@dbp-toolkit/common',
                                'misc/browser-check.js',
                            ),
                            dest: distDir + '/' + privatePath,
                        },
                    ],
                })),
            !whitelabel &&
                (await assetPlugin(pkg.name, distDir, {
                    copyTargets: [
                        {src: customAssetsPath + 'silent-check-sso.html', dest: distDir},
                        {
                            src: customAssetsPath + 'htaccess-shared',
                            dest: distDir + '/shared/',
                            rename: '.htaccess',
                        },
                        {
                            src: customAssetsPath + '*.css',
                            dest: distDir + '/' + privatePath,
                        },
                        {
                            src: customAssetsPath + '*.svg',
                            dest: distDir + '/' + privatePath,
                        },
                        {
                            src: customAssetsPath + 'icon/*',
                            dest: distDir + '/' + (await getDistPath(pkg.name, 'icon')),
                        },
                        {
                            src: customAssetsPath + 'site.webmanifest',
                            dest: distDir,
                            rename: pkg.internalName + '.webmanifest',
                        },
                        {src: customAssetsPath + '*.metadata.json', dest: distDir},
                        {
                            src: await getPackagePath('@tugraz/font-source-sans-pro', 'files'),
                            dest: distDir + '/' + (await getDistPath(pkg.name, 'fonts')),
                            rename: 'source-sans-pro',
                        },
                        {
                            src: await getPackagePath('@tugraz/web-components', 'src/spinner.js'),
                            dest: distDir + '/' + privatePath,
                        },
                        {
                            src: await getPackagePath(
                                '@dbp-toolkit/common',
                                'misc/browser-check.js',
                            ),
                            dest: distDir + '/' + privatePath,
                        },
                    ],
                })),
            watch
                ? serve({
                      contentBase: 'build',
                      host: '127.0.0.1',
                      port: await getPort('127.0.0.1', [8001, 8004]),
                      historyApiFallback: config.basePath + pkg.internalName + '.html',
                      headers: {
                          'Content-Security-Policy': config.CSP,
                      },
                  })
                : false,
            watch && {
                name: 'log-rebuild',
                writeBundle() {
                    console.log(`\n[${new Date().toLocaleString()}] ${distDir} rebuilt\n`);
                },
            },
        ],
    };
})();
