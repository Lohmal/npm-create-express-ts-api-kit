# create-express-ts-api-kit

Interactive CLI to scaffold an Express + TypeScript backend API with optional modules and auth architectures.

## Features

- Interactive project generator (or fully CLI-driven `--yes` mode)
- Custom auth modes:
	- `jwt_refresh`
	- `session_only`
	- `session_jwt`
	- `session_jwt_refresh`
- Auth transport modes:
	- `cookie`
	- `bearer`
	- `dual`
- Session storage options:
	- `redis`
	- `memory`
	- `database`
- Optional integrations:
	- Prisma or Mongoose
	- Redis
	- Nodemailer
	- Swagger
	- i18n
	- Docker
	- MQTT / Socket.IO

## Local Usage

1. Install dependencies:
```bash
npm install
```

2. Run CLI interactively:
```bash
node ./bin/create-express-ts-api.js
```

3. Or run with CLI flags:
```bash
node ./bin/create-express-ts-api.js --project demo-api --yes --auth --auth-provider custom --auth-mode basic --auth-mechanism session_only --auth-transport dual --session-storage database --database prisma --prisma-version 6.19 --force
```

## CLI Options

```text
--help, -h
--yes, -y
--project <name>
--port <number>
--prefix <value>

--auth / --no-auth
--auth-provider <custom|authjs>
--auth-mode <basic|role>
--auth-mechanism <jwt_refresh|session_only|session_jwt|session_jwt_refresh>
--auth-transport <cookie|bearer|dual>
--session-storage <redis|memory|database>

--database <none|mongoose|prisma>
--prisma-version <latest|6.19>

--install / --no-install
--git / --no-git
--force
```

## Nodemailer Template

When Nodemailer is enabled, generated `src/lib/mailer.ts` includes:

- `sendMail(...)`
- `buildStandardEmailHtml(...)`
- `sendTemplatedMail(...)`

`buildStandardEmailHtml` is a standard starter HTML email template intended for user customization.

## Publish to npm

1. Login:
```bash
npm login
```

2. Bump version:
```bash
npm version patch
```

3. Dry-run package check:
```bash
npm pack
```

4. Publish:
```bash
npm publish --access public
```

## Use via npx

If package name is `create-express-ts-api-kit`:

```bash
npx create-express-ts-api-kit@latest my-backend
```

If you want to explicitly run the bin command name:

```bash
npx --package create-express-ts-api-kit create-express-ts-api my-backend
```

If package name is scoped, use full scoped name in `npx`.
