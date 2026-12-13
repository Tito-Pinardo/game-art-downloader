/** Texts of the update notice, in the languages of the application. */
export interface UpdateTexts {
	/** `{version}` is replaced by the new version. */
	readonly ready: string;
	readonly readyDetail: string;
	readonly restart: string;
	readonly available: string;
	readonly availableDetail: string;
	readonly download: string;
	readonly later: string;
}

const ENGLISH: UpdateTexts = {
	ready: 'Version {version} is ready',
	readyDetail: 'Restart now to use it, or it will be installed when you close the application.',
	restart: 'Restart now',
	available: 'Version {version} is available',
	availableDetail: 'Download the new package and install it as you did the first time.',
	download: 'Open the download page',
	later: 'Later',
};

const TEXTS: Readonly<Record<string, UpdateTexts>> = {
	en: ENGLISH,
	es: {
		ready: 'La versión {version} está lista',
		readyDetail: 'Reinicia ahora para usarla o se instalará al cerrar la aplicación.',
		restart: 'Reiniciar ahora',
		available: 'La versión {version} está disponible',
		availableDetail: 'Descarga el paquete nuevo e instálalo como la primera vez.',
		download: 'Abrir la página de descarga',
		later: 'Más tarde',
	},
	de: {
		ready: 'Version {version} ist bereit',
		readyDetail: 'Starte jetzt neu, um sie zu verwenden, oder sie wird beim Schließen der Anwendung installiert.',
		restart: 'Jetzt neu starten',
		available: 'Version {version} ist verfügbar',
		availableDetail: 'Lade das neue Paket herunter und installiere es wie beim ersten Mal.',
		download: 'Downloadseite öffnen',
		later: 'Später',
	},
	fr: {
		ready: 'La version {version} est prête',
		readyDetail: 'Redémarrez maintenant pour l’utiliser, ou elle sera installée à la fermeture de l’application.',
		restart: 'Redémarrer maintenant',
		available: 'La version {version} est disponible',
		availableDetail: 'Téléchargez le nouveau paquet et installez-le comme la première fois.',
		download: 'Ouvrir la page de téléchargement',
		later: 'Plus tard',
	},
	pt: {
		ready: 'A versão {version} está pronta',
		readyDetail: 'Reinicie agora para usá-la ou ela será instalada ao fechar o aplicativo.',
		restart: 'Reiniciar agora',
		available: 'A versão {version} está disponível',
		availableDetail: 'Baixe o novo pacote e instale-o como da primeira vez.',
		download: 'Abrir a página de download',
		later: 'Mais tarde',
	},
	ru: {
		ready: 'Версия {version} готова',
		readyDetail: 'Перезапустите приложение сейчас, или она установится при его закрытии.',
		restart: 'Перезапустить сейчас',
		available: 'Доступна версия {version}',
		availableDetail: 'Скачайте новый пакет и установите его так же, как в первый раз.',
		download: 'Открыть страницу загрузки',
		later: 'Позже',
	},
	ja: {
		ready: 'バージョン {version} の準備ができました',
		readyDetail: '今すぐ再起動して使用するか、アプリを閉じたときにインストールされます。',
		restart: '今すぐ再起動',
		available: 'バージョン {version} を利用できます',
		availableDetail: '新しいパッケージをダウンロードし、初回と同じ方法でインストールしてください。',
		download: 'ダウンロードページを開く',
		later: '後で',
	},
	zh: {
		ready: '版本 {version} 已准备就绪',
		readyDetail: '立即重启即可使用，或在关闭应用时自动安装。',
		restart: '立即重启',
		available: '版本 {version} 可供下载',
		availableDetail: '请下载新的安装包，并按首次安装的方式进行安装。',
		download: '打开下载页面',
		later: '稍后',
	},
};

/** Texts for a language tag such as `es-ES`; English when there is none. */
export function updateTexts(locale: string): UpdateTexts {
	return TEXTS[locale.split('-')[0]?.toLowerCase() ?? ''] ?? ENGLISH;
}
