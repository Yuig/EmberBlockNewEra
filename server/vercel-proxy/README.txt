Запасной адрес сервера входа Ember ID (на случай, если *.workers.dev не открывается без VPN)

Что это: пустой проект Vercel, который просто пересылает все запросы на твой сервер в Cloudflare.
Логики и секретов в нём нет, токены бота остаются в Cloudflare.

1. Создай новый проект Vercel из этой папки (в ней только vercel.json), например командой
   "npx vercel --prod" внутри папки server/vercel-proxy, либо загрузи папку через сайт vercel.com.
   Если твой адрес workers.dev другой, поправь destination в vercel.json.
2. Получишь адрес вида https://emberblock-auth.vercel.app
3. Проверь в браузере без VPN: https://emberblock-auth.vercel.app/auth/info
   Должен показаться JSON с именем бота.
4. Впиши адрес в src/backend.js, массив AUTH_MIRRORS:
      const AUTH_MIRRORS = ['https://emberblock-auth.vercel.app'];
   и пересобери лаунчер. Основной адрес остаётся первым, запасной включается, если он не отвечает.
