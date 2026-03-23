#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";
import chalk from "chalk";
import inquirer from "inquirer";

async function main() {
  printBanner();

  const cli = parseCliArgs(process.argv.slice(2));

  if (cli.help) {
    printHelp();
    return;
  }

  const answers = await askQuestions(cli);
  const targetDir = path.resolve(process.cwd(), answers.projectName);
  await prepareTargetDir(targetDir, answers.force);

  const options = normalizeAnswers(answers);
  const files = buildProjectFiles(options);

  for (const [relativePath, content] of Object.entries(files)) {
    const filePath = path.join(targetDir, relativePath);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, content, "utf8");
  }

  console.log(chalk.green("\nProject scaffolded successfully."));
  console.log(chalk.gray(`Path: ${targetDir}`));

  if (options.installDependencies) {
    installDependencies(targetDir, options);
  } else {
    console.log(chalk.yellow("\nSkipped dependency installation by choice."));
  }

  if (options.initGit) {
    runCommand("git", ["init"], targetDir, "Initialize git repository");
  }

  printNextSteps(options.projectName);
}

function printBanner() {
  console.log(chalk.cyan("create-express-ts-api"));
  console.log(chalk.gray("Interactive Express + TypeScript backend generator\n"));
}

function parseCliArgs(argv) {
  const parsed = {
    help: false,
    yes: false,
    projectName: undefined,
    port: undefined,
    apiPrefix: undefined,
    includeAuth: undefined,
    authProvider: undefined,
    authMode: undefined,
    authMechanism: undefined,
    authTransport: undefined,
    sessionStorage: undefined,
    database: undefined,
    prismaVersion: undefined,
    force: undefined,
    installDependencies: undefined,
    initGit: undefined,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (!arg.startsWith("-") && !parsed.projectName) {
      parsed.projectName = arg;
      continue;
    }

    if (arg === "--help" || arg === "-h") parsed.help = true;
    else if (arg === "--yes" || arg === "-y") parsed.yes = true;
    else if (arg === "--project" && argv[i + 1]) parsed.projectName = argv[++i];
    else if (arg === "--port" && argv[i + 1]) parsed.port = argv[++i];
    else if (arg === "--prefix" && argv[i + 1]) parsed.apiPrefix = argv[++i];
    else if (arg === "--auth") parsed.includeAuth = true;
    else if (arg === "--no-auth") parsed.includeAuth = false;
    else if (arg === "--auth-provider" && argv[i + 1]) parsed.authProvider = argv[++i];
    else if (arg === "--auth-mode" && argv[i + 1]) parsed.authMode = argv[++i];
    else if (arg === "--auth-mechanism" && argv[i + 1]) parsed.authMechanism = argv[++i];
    else if (arg === "--auth-transport" && argv[i + 1]) parsed.authTransport = argv[++i];
    else if (arg === "--session-storage" && argv[i + 1]) parsed.sessionStorage = argv[++i];
    else if (arg === "--database" && argv[i + 1]) parsed.database = argv[++i];
    else if (arg === "--prisma-version" && argv[i + 1]) parsed.prismaVersion = argv[++i];
    else if (arg === "--install") parsed.installDependencies = true;
    else if (arg === "--no-install") parsed.installDependencies = false;
    else if (arg === "--git") parsed.initGit = true;
    else if (arg === "--no-git") parsed.initGit = false;
    else if (arg === "--force") parsed.force = true;
  }

  return parsed;
}

function printHelp() {
  console.log(
    [
      "Usage:",
      "  create-express-ts-api [project-name] [options]",
      "",
      "Options:",
      "  --help, -h            Show help",
      "  --yes, -y             Skip prompts and use defaults",
      "  --project <name>      Project folder name",
      "  --port <number>       Server port",
      "  --prefix <value>      API prefix (example: /api/v1)",
      "  --auth                Enable auth module",
      "  --no-auth             Disable auth module",
      "  --auth-provider <v>   Auth provider (custom, authjs)",
      "  --auth-mode <v>       Auth mode (basic, role)",
      "  --auth-mechanism <v>  Auth mechanism (jwt_refresh, session_only, session_jwt, session_jwt_refresh)",
      "  --auth-transport <v>  Auth transport (cookie, bearer, dual)",
      "  --session-storage <v> Session storage (redis, memory, database)",
      "  --database <v>        Database (none, mongoose, prisma)",
      "  --prisma-version <v>  Prisma version (latest, 6.19)",
      "  --install             Install dependencies",
      "  --no-install          Skip dependency install",
      "  --git                 Initialize git repository",
      "  --no-git              Skip git init",
      "  --force               Overwrite generated files if target exists",
    ].join("\n"),
  );
}

async function askQuestions(cli) {
  const defaults = {
    projectName: cli.projectName || "my-backend-api",
    port: cli.port || "3000",
    apiPrefix: cli.apiPrefix || "/api/v1",
    includeHealth: true,
    includeAuth: cli.includeAuth ?? true,
    authProvider: cli.authProvider || "custom",
    database: cli.database || "mongoose",
    prismaVersion: cli.prismaVersion || "latest",
    includeSocketIO: false,
    includeMQTT: false,
    includeRedis: false,
    includeNodemailer: false,
    includeDocker: false,
    includeZod: false,
    includeGithubWorkflow: false,
    includeApiDocs: true,
    includeI18nErrors: false,
    includeAuditLog: true,
    includeBruteforce: true,
    includePermissionMiddleware: true,
    includeSoftDeleteUsers: false,
    includeEmailVerification: false,
    includeDetailedHealth: true,
    includeNodemon: true,
    authMode: cli.authMode || "basic",
    authMechanism: cli.authMechanism || "jwt_refresh",
    authTransport: cli.authTransport || "dual",
    sessionStorage: cli.sessionStorage || "redis",
    authEndpoints: ["login", "register", "me"],
    forgotPasswordByEmail: true,
    accessTokenExpiresIn: "1h",
    resetTokenExpiresMinutes: "15",
    includeRolePermissions: false,
    roles: ["admin", "user"],
    installDependencies: cli.installDependencies ?? true,
    initGit: cli.initGit ?? true,
    force: cli.force ?? false,
  };

  if (cli.yes) {
    // Merge CLI parameters with defaults
    return {
      ...defaults,
      projectName: cli.projectName || defaults.projectName,
      port: cli.port || defaults.port,
      apiPrefix: cli.apiPrefix || defaults.apiPrefix,
      includeAuth: cli.includeAuth ?? defaults.includeAuth,
      authProvider: cli.authProvider || defaults.authProvider,
      authMode: cli.authMode || defaults.authMode,
      authMechanism: cli.authMechanism || defaults.authMechanism,
      authTransport: cli.authTransport || defaults.authTransport,
      sessionStorage: cli.sessionStorage || defaults.sessionStorage,
      database: cli.database || defaults.database,
      prismaVersion: cli.prismaVersion || defaults.prismaVersion,
      installDependencies: cli.installDependencies ?? defaults.installDependencies,
      initGit: cli.initGit ?? defaults.initGit,
      force: cli.force ?? defaults.force,
    };
  }

  return inquirer.prompt([
    {
      type: "input",
      name: "projectName",
      message: "Project folder name:",
      default: defaults.projectName,
      validate(value) {
        return value?.trim() ? true : "Project name is required.";
      },
    },
    {
      type: "input",
      name: "port",
      message: "Default server port:",
      default: defaults.port,
      validate(value) {
        const n = Number(value);
        return Number.isInteger(n) && n > 0 && n <= 65535 ? true : "Enter a valid port between 1 and 65535.";
      },
    },
    {
      type: "input",
      name: "apiPrefix",
      message: "API prefix:",
      default: defaults.apiPrefix,
      validate(value) {
        return value?.trim() ? true : "API prefix is required.";
      },
    },
    {
      type: "confirm",
      name: "includeHealth",
      message: "Include health endpoint?",
      default: defaults.includeHealth,
    },
    {
      type: "confirm",
      name: "includeAuth",
      message: "Include auth module?",
      default: defaults.includeAuth,
    },
    {
      type: "list",
      name: "authProvider",
      message: "Authentication system:",
      choices: [
        { name: "Custom Auth (JWT + Sessions)", value: "custom" },
        { name: "AuthJS (@auth/express + Prisma adapter)", value: "authjs" },
      ],
      default: defaults.authProvider,
      when(answers) {
        return Boolean(answers.includeAuth);
      },
    },
    {
      type: "list",
      name: "authMechanism",
      message: "Auth mechanism for Custom Auth:",
      choices: [
        { name: "JWT + Refresh", value: "jwt_refresh" },
        { name: "Session only (JWT yok)", value: "session_only" },
        { name: "Session + JWT", value: "session_jwt" },
        { name: "Session + JWT + Refresh", value: "session_jwt_refresh" },
      ],
      default: defaults.authMechanism,
      when(answers) {
        return Boolean(answers.includeAuth) && answers.authProvider === "custom";
      },
    },
    {
      type: "list",
      name: "authTransport",
      message: "Auth transport mode:",
      choices: [
        { name: "Cookie only", value: "cookie" },
        { name: "Bearer header only", value: "bearer" },
        { name: "Dual (cookie + bearer)", value: "dual" },
      ],
      default: defaults.authTransport,
      when(answers) {
        return Boolean(answers.includeAuth) && answers.authProvider === "custom";
      },
    },
    {
      type: "list",
      name: "sessionStorage",
      message: "Session storage option:",
      choices: [
        { name: "Redis (recommended for production)", value: "redis" },
        { name: "In-Memory (development only)", value: "memory" },
        { name: "Database (Prisma/Mongoose)", value: "database" },
      ],
      default: "redis",
      when(answers) {
        return (
          Boolean(answers.includeAuth) &&
          answers.authProvider === "custom" &&
          ["session_only", "session_jwt", "session_jwt_refresh"].includes(answers.authMechanism)
        );
      },
    },
    {
      type: "list",
      name: "authMode",
      message: "Auth mode:",
      choices: [
        { name: "Basic", value: "basic" },
        { name: "Role based", value: "role" },
      ],
      default: defaults.authMode,
      when(answers) {
        return Boolean(answers.includeAuth) && answers.authProvider === "custom";
      },
    },
    {
      type: "checkbox",
      name: "authEndpoints",
      message: "Which auth endpoints should be generated?",
      choices(answers) {
        const baseChoices = [
          { name: "POST /auth/login", value: "login", checked: true },
          { name: "POST /auth/register", value: "register", checked: true },
          { name: "POST /auth/forgot-password", value: "forgot-password", checked: false },
          { name: "POST /auth/reset-password", value: "reset-password", checked: false },
          { name: "GET /auth/me", value: "me", checked: true },
        ];

        if (answers.authMode === "role") {
          baseChoices.splice(4, 0, { name: "POST /auth/change-role", value: "change-role", checked: false });
        }

        return baseChoices;
      },
      validate(value) {
        return Array.isArray(value) && value.length > 0 ? true : "Pick at least one endpoint.";
      },
      when(answers) {
        return Boolean(answers.includeAuth) && answers.authProvider === "custom";
      },
    },
    {
      type: "confirm",
      name: "forgotPasswordByEmail",
      message: "Forgot password should send e-mail?",
      default: true,
      when(answers) {
        return (
          Boolean(answers.includeAuth) &&
          answers.authProvider === "custom" &&
          Array.isArray(answers.authEndpoints) &&
          answers.authEndpoints.includes("forgot-password")
        );
      },
    },
    {
      type: "input",
      name: "accessTokenExpiresIn",
      message: "Token/session expires in (e.g. 15m, 1h, 7d):",
      default: defaults.accessTokenExpiresIn,
      when(answers) {
        return Boolean(answers.includeAuth) && answers.authProvider === "custom";
      },
    },
    {
      type: "input",
      name: "resetTokenExpiresMinutes",
      message: "Reset token expire minutes:",
      default: defaults.resetTokenExpiresMinutes,
      validate(value) {
        const n = Number(value);
        return Number.isInteger(n) && n > 0 ? true : "Enter a positive integer.";
      },
      when(answers) {
        return (
          Boolean(answers.includeAuth) &&
          answers.authProvider === "custom" &&
          Array.isArray(answers.authEndpoints) &&
          (answers.authEndpoints.includes("forgot-password") || answers.authEndpoints.includes("reset-password"))
        );
      },
    },
    {
      type: "input",
      name: "roles",
      message: "Role names (comma separated):",
      default: defaults.roles.join(","),
      when(answers) {
        return Boolean(answers.includeAuth) && answers.authProvider === "custom" && answers.authMode === "role";
      },
    },
    {
      type: "list",
      name: "database",
      message: "Database option:",
      choices: [
        { name: "No database", value: "none" },
        { name: "MongoDB with Mongoose", value: "mongoose" },
        { name: "MongoDB with Prisma", value: "prisma" },
      ],
      default: defaults.database,
      when(answers) {
        return answers.authProvider === "custom";
      },
    },
    {
      type: "list",
      name: "prismaVersion",
      message: "Prisma version:",
      choices: [
        { name: "Latest", value: "latest" },
        { name: "Pin to 6.19", value: "6.19" },
      ],
      default: defaults.prismaVersion,
      when(answers) {
        return answers.database === "prisma" || answers.authProvider === "authjs";
      },
    },
    {
      type: "confirm",
      name: "includeRolePermissions",
      message: "Include Role/Permission Prisma schema template?",
      default: defaults.includeRolePermissions,
      when(answers) {
        return (
          answers.database === "prisma" &&
          Boolean(answers.includeAuth) &&
          answers.authProvider === "custom" &&
          answers.authMode === "role"
        );
      },
    },
    {
      type: "confirm",
      name: "includeSocketIO",
      message: "Include Socket.IO setup?",
      default: defaults.includeSocketIO,
    },
    {
      type: "confirm",
      name: "includeMQTT",
      message: "Include MQTT setup?",
      default: defaults.includeMQTT,
    },
    {
      type: "confirm",
      name: "includeRedis",
      message: "Include Redis integration?",
      default: defaults.includeRedis,
    },
    {
      type: "confirm",
      name: "includeNodemailer",
      message: "Include Nodemailer integration?",
      default: defaults.includeNodemailer,
    },
    {
      type: "confirm",
      name: "includeZod",
      message: "Include Zod validation setup?",
      default: defaults.includeZod,
    },
    {
      type: "confirm",
      name: "includeDocker",
      message: "Include Dockerfile + docker-compose?",
      default: defaults.includeDocker,
    },
    {
      type: "confirm",
      name: "includeGithubWorkflow",
      message: "Include GitHub Actions VPS deploy workflow template?",
      default: defaults.includeGithubWorkflow,
    },
    {
      type: "confirm",
      name: "includeApiDocs",
      message: "Include Swagger docs endpoint?",
      default: defaults.includeApiDocs,
    },
    {
      type: "confirm",
      name: "includeI18nErrors",
      message: "Include i18n error messages (TR/EN)?",
      default: defaults.includeI18nErrors,
    },
    {
      type: "confirm",
      name: "includeAuditLog",
      message: "Include auth audit logging (login/reset/role change)?",
      default: defaults.includeAuditLog,
      when(answers) {
        return Boolean(answers.includeAuth);
      },
    },
    {
      type: "confirm",
      name: "includeBruteforce",
      message: "Include brute-force protection (IP + email)?",
      default: defaults.includeBruteforce,
      when(answers) {
        return Boolean(answers.includeAuth);
      },
    },
    {
      type: "confirm",
      name: "includePermissionMiddleware",
      message: "Include permission middleware (canUserCreate etc)?",
      default: defaults.includePermissionMiddleware,
      when(answers) {
        return Boolean(answers.includeAuth) && answers.authMode === "role";
      },
    },
    {
      type: "confirm",
      name: "includeEmailVerification",
      message: "Include email verification endpoints?",
      default: defaults.includeEmailVerification,
      when(answers) {
        return Boolean(answers.includeAuth);
      },
    },
    {
      type: "confirm",
      name: "includeSoftDeleteUsers",
      message: "Include sample users module with soft delete/restore?",
      default: defaults.includeSoftDeleteUsers,
    },
    {
      type: "confirm",
      name: "includeDetailedHealth",
      message: "Detailed health checks (db/redis/mqtt status)?",
      default: defaults.includeDetailedHealth,
      when(answers) {
        return Boolean(answers.includeHealth);
      },
    },
    {
      type: "confirm",
      name: "includeNodemon",
      message: "Use nodemon for development?",
      default: defaults.includeNodemon,
    },
    {
      type: "confirm",
      name: "installDependencies",
      message: "Install latest dependencies now?",
      default: defaults.installDependencies,
    },
    {
      type: "confirm",
      name: "initGit",
      message: "Initialize git repository?",
      default: defaults.initGit,
    },
    {
      type: "confirm",
      name: "force",
      message: "If target exists, overwrite generated files?",
      default: defaults.force,
    },
  ]);
}

async function prepareTargetDir(targetDir, force) {
  const exists = await pathExists(targetDir);
  if (!exists) {
    await fs.mkdir(targetDir, { recursive: true });
    return;
  }

  const entries = await fs.readdir(targetDir);
  if (entries.length === 0) {
    return;
  }

  if (!force) {
    const { shouldContinue } = await inquirer.prompt([
      {
        type: "confirm",
        name: "shouldContinue",
        message: "Target directory is not empty. Continue and overwrite generated files only?",
        default: false,
      },
    ]);

    if (!shouldContinue) {
      console.log(chalk.yellow("Aborted by user."));
      process.exit(0);
    }
  }
}

function normalizeAnswers(answers) {
  const apiPrefix = String(answers.apiPrefix || "/api/v1").trim();
  const authMode = answers.authMode === "role" ? "role" : "basic";
  const authEndpointsRaw = Array.isArray(answers.authEndpoints) ? answers.authEndpoints : ["login", "register", "me"];
  const authEndpoints = authMode === "role" ? authEndpointsRaw : authEndpointsRaw.filter((x) => x !== "change-role");
  const roles = String(answers.roles || "admin,user")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  const forgotPasswordByEmail = Boolean(answers.forgotPasswordByEmail);
  const includeAuth = Boolean(answers.includeAuth);

  // AuthJS requires Prisma
  let database = ["none", "mongoose", "prisma"].includes(answers.database) ? answers.database : "none";
  const authProvider = includeAuth && answers.authProvider === "authjs" ? "authjs" : "custom";
  if (includeAuth && authProvider === "authjs") {
    database = "prisma";
  }

  const includeRolePermissions =
    includeAuth &&
    authMode === "role" &&
    (database === "mongoose" || database === "prisma") &&
    Boolean(answers.includeRolePermissions);
  const includeNodemailer =
    Boolean(answers.includeNodemailer) ||
    (includeAuth && authEndpoints.includes("forgot-password") && forgotPasswordByEmail);

  const customAuthMechanismCandidates = ["jwt_refresh", "session_only", "session_jwt", "session_jwt_refresh"];
  const authMechanism = customAuthMechanismCandidates.includes(answers.authMechanism)
    ? answers.authMechanism
    : "jwt_refresh";
  const usesSession = ["session_only", "session_jwt", "session_jwt_refresh"].includes(authMechanism);
  const usesJwt = authMechanism !== "session_only";
  const usesRefresh = ["jwt_refresh", "session_jwt_refresh"].includes(authMechanism);

  const authTransport = ["cookie", "bearer", "dual"].includes(answers.authTransport) ? answers.authTransport : "dual";

  const sessionStorage =
    usesSession && ["redis", "memory", "database"].includes(answers.sessionStorage)
      ? answers.sessionStorage
      : usesSession
        ? "redis"
        : "memory";

  // Enforce database selection when sessionStorage requires it
  if (usesSession && sessionStorage === "database" && database === "none") {
    database = "mongoose";
  }

  const includeRedis = usesSession && sessionStorage === "redis" ? true : Boolean(answers.includeRedis);

  return {
    projectName: String(answers.projectName).trim(),
    port: Number(answers.port),
    apiPrefix: apiPrefix.startsWith("/") ? apiPrefix : `/${apiPrefix}`,
    includeHealth: Boolean(answers.includeHealth),
    includeAuth,
    authProvider,
    authMode,
    authMechanism,
    authTransport,
    usesSession,
    usesJwt,
    usesRefresh,
    sessionStorage,
    authEndpoints,
    forgotPasswordByEmail,
    accessTokenExpiresIn: String(answers.accessTokenExpiresIn || "1h").trim(),
    resetTokenExpiresMinutes: Number(answers.resetTokenExpiresMinutes || "15"),
    roles: roles.length > 0 ? roles : ["admin", "user"],
    database,
    prismaVersion: answers.prismaVersion === "6.19" ? "6.19" : "latest",
    includeRolePermissions,
    includeSocketIO: Boolean(answers.includeSocketIO),
    includeMQTT: Boolean(answers.includeMQTT),
    includeRedis,
    includeNodemailer,
    includeZod: Boolean(answers.includeZod),
    includeDocker: Boolean(answers.includeDocker),
    includeGithubWorkflow: Boolean(answers.includeGithubWorkflow),
    includeApiDocs: Boolean(answers.includeApiDocs),
    includeI18nErrors: Boolean(answers.includeI18nErrors),
    includeAuditLog: Boolean(answers.includeAuditLog),
    includeBruteforce: Boolean(answers.includeBruteforce),
    includePermissionMiddleware:
      authMode === "role" &&
      Boolean(answers.includePermissionMiddleware) &&
      database === "prisma" &&
      includeRolePermissions,
    includeSoftDeleteUsers: Boolean(answers.includeSoftDeleteUsers),
    includeEmailVerification: Boolean(answers.includeEmailVerification),
    includeDetailedHealth: Boolean(answers.includeDetailedHealth),
    includeNodemon: Boolean(answers.includeNodemon),
    installDependencies: Boolean(answers.installDependencies),
    initGit: Boolean(answers.initGit),
    force: Boolean(answers.force),
  };
}

function buildProjectFiles(options) {
  const files = {
    ".gitignore": buildGitignore(),
    "package.json": buildPackageJson(options),
    "tsconfig.json": buildTsConfig(),
    ".env.example": buildEnvExample(options),
    "README.md": buildGeneratedReadme(options),
    "HOWTOUSE.md": buildHowToUseMd(options),
    "src/server.ts": buildServerTs(options),
    "src/app.ts": buildAppTs(options),
    "src/config/env.ts": buildEnvTs(options),
    "src/controllers/.gitkeep": "",
    "src/routes/index.ts": buildRouteIndexTs(options),
    "src/middlewares/error.middleware.ts": buildErrorMiddlewareTs(options),
    "src/services/.gitkeep": "",
    "src/lib/response.ts": buildResponseLibTs(),
    "src/repositories/.gitkeep": "",
    "src/schemas/.gitkeep": "",
    "src/types/express/index.d.ts": buildExpressTypesTs(),
  };

  // Auth files - Custom Auth or AuthJS
  if (options.includeAuth) {
    if (options.authProvider === "authjs") {
      // AuthJS setup
      files["src/auth.config.ts"] = buildAuthJsConfigTs(options);
      files["src/routes/auth.routes.ts"] = buildAuthJsRoutesTs();
    } else {
      // Custom Auth setup (default)
      files["src/controllers/auth.controller.ts"] = buildAuthControllerTs(options);
      files["src/services/auth.service.ts"] = buildAuthServiceTs(options);
      files["src/lib/string-validation.ts"] = buildStringValidationLibTs();
      files["src/lib/auth-validation.ts"] = buildAuthValidationLibTs(options);
      files["src/repositories/auth.repository.ts"] = buildAuthRepositoryTs(options);
      files["src/middlewares/auth.middleware.ts"] = buildAuthMiddlewareTs(options);
      files["src/routes/auth.routes.ts"] = buildAuthRoutesTs(options);
    }
  }

  if (options.includeI18nErrors) {
    files["src/i18n/messages.ts"] = buildI18nMessagesTs();
    files["src/i18n/index.ts"] = buildI18nTs();
    files["src/middlewares/i18n.middleware.ts"] = buildI18nMiddlewareTs();
  }

  if (options.includeZod) {
    files["src/lib/validation.ts"] = buildValidationLibTs();
    files["src/middlewares/validation.middleware.ts"] = buildValidationMiddlewareTs();
  }

  if (options.includeHealth) {
    files["src/controllers/health.controller.ts"] = buildHealthControllerTs(options);
    files["src/routes/health.routes.ts"] = buildHealthRoutesTs();
    if (options.includeDetailedHealth) {
      files["src/services/health.service.ts"] = buildHealthServiceTs(options);
    }
  }

  if (options.includeAuth) {
    if (options.database === "mongoose" && options.authMode === "role") {
      files["src/repositories/role.repository.ts"] = buildMongooseRoleRepositoryTs();
    }
    files["src/repositories/session.repository.ts"] = buildSessionRepositoryTs(options);
    files["src/lib/session.ts"] = buildSessionLibTs(options);
    files["src/types/session/index.d.ts"] = buildSessionTypesTs();

    if (options.includeAuditLog) {
      files["src/services/audit.service.ts"] = buildAuditServiceTs(options);
    }

    if (options.includeBruteforce) {
      files["src/middlewares/bruteforce.middleware.ts"] = buildBruteforceMiddlewareTs();
    }

    if (options.includePermissionMiddleware) {
      files["src/middlewares/permission.middleware.ts"] = buildPermissionMiddlewareTs();
    }

    if (options.includeZod) {
      files["src/schemas/auth.schema.ts"] = buildAuthSchemaTs(options);
    }
  }

  if (options.database === "mongoose" || options.database === "prisma") {
    files["src/config/database.ts"] = buildDatabaseTs(options);
  }

  if (options.database === "prisma") {
    files["prisma/schema.prisma"] = buildPrismaSchema(options);
    files["prisma/prisma.config.ts"] = buildPrismaConfigTs();
    files["prisma/seed.ts"] = buildPrismaSeedTs(options);

    if (options.prismaVersion === "6.19") {
      files[".vscode/settings.json"] = JSON.stringify({ "prisma.pinToPrisma6": true }, null, 2) + "\n";
    }
  }

  if (options.includeSocketIO) {
    files["src/socket/io.ts"] = buildSocketTs();
  }

  if (options.includeMQTT) {
    files["src/mqtt/client.ts"] = buildMqttTs();
  }

  if (options.includeRedis) {
    files["src/config/redis.ts"] = buildRedisTs();
  }

  if (options.includeNodemailer) {
    files["src/lib/mailer.ts"] = buildMailerTs();
  }

  if (options.includeDocker) {
    files["Dockerfile"] = buildDockerfile();
    files["docker-compose.yml"] = buildDockerCompose(options);
  }

  if (options.includeGithubWorkflow) {
    files[".github/workflows/deploy-vps.yml"] = buildGithubDeployWorkflow(options);
  }

  if (options.includeApiDocs) {
    files["src/routes/docs.routes.ts"] = buildDocsRoutesTs();
    files["src/docs/openapi.ts"] = buildOpenApiDocsTs(options);
  }

  if (options.includeSoftDeleteUsers) {
    files["src/repositories/user.repository.ts"] = buildUsersRepositoryTs(options);
    files["src/services/user.service.ts"] = buildUsersServiceTs();
    files["src/controllers/user.controller.ts"] = buildUsersControllerTs();
    files["src/routes/users.routes.ts"] = buildUsersRoutesTs();
  }

  return files;
}

function installDependencies(projectDir, options) {
  const deps = ["express", "cors", "helmet", "morgan", "dotenv", "http-status-codes"];
  const devDeps = ["typescript", "tsx", "@types/node", "@types/express", "@types/cors", "@types/morgan"];

  if (options.includeNodemon) {
    devDeps.push("nodemon");
  }

  if (options.includeAuth) {
    deps.push("jsonwebtoken", "bcryptjs", "express-session", "uuid");
    devDeps.push("@types/jsonwebtoken", "@types/bcryptjs", "@types/express-session");

    if (options.authProvider === "authjs") {
      deps.push("@auth/core", "@auth/express", "@auth/prisma-adapter");
      if (options.database !== "prisma") {
        // Force Prisma for AuthJS
        if (options.prismaVersion === "6.19") {
          deps.push("@prisma/client@6.19.0");
          devDeps.push("prisma@6.19.0");
        } else {
          deps.push("@prisma/client");
          devDeps.push("prisma");
        }
      }
    }
  }

  if (options.includeZod) {
    deps.push("zod");
  }

  if (options.includeApiDocs) {
    deps.push("swagger-ui-express");
    devDeps.push("@types/swagger-ui-express");
  }

  if (options.database === "mongoose") {
    deps.push("mongoose");
  }

  if (options.database === "prisma") {
    if (options.prismaVersion === "6.19") {
      deps.push("@prisma/client@6.19.0");
      devDeps.push("prisma@6.19.0");
    } else {
      deps.push("@prisma/client");
      devDeps.push("prisma");
    }
  }

  if (options.includeSocketIO) {
    deps.push("socket.io");
  }

  if (options.includeMQTT) {
    deps.push("mqtt");
  }

  if (options.includeRedis) {
    deps.push("redis", "connect-redis");
  }

  if (options.includeNodemailer) {
    deps.push("nodemailer");
    devDeps.push("@types/nodemailer");
  }

  runCommand("npm", ["install", ...unique(deps)], projectDir, "Install runtime dependencies (latest)");
  runCommand("npm", ["install", "-D", ...unique(devDeps)], projectDir, "Install development dependencies (latest)");
}

function unique(items) {
  return [...new Set(items)];
}

function runCommand(command, args, cwd, label) {
  console.log(chalk.cyan(`\n${label}...`));
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.status !== 0) {
    console.log(chalk.red(`Command failed: ${command} ${args.join(" ")}`));
    process.exit(result.status || 1);
  }
}

function printNextSteps(projectName) {
  console.log(chalk.green("\nNext steps:"));
  console.log(`  cd ${projectName}`);
  console.log("  npm run dev");
  console.log("");
  console.log("Prisma is not generated automatically. If you selected Prisma run:");
  console.log("  npx prisma generate");
}

async function pathExists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

function buildGitignore() {
  return ["node_modules/", "dist/", ".env", ".DS_Store", "*.log"].join("\n") + "\n";
}

function buildPackageJson(options) {
  const devScript = options.includeNodemon
    ? 'nodemon --watch src --ext ts --exec "tsx src/server.ts"'
    : "tsx watch src/server.ts";

  const pkg = {
    name: options.projectName,
    version: "1.0.0",
    private: true,
    type: "commonjs",
    scripts: {
      dev: devScript,
      build: "tsc -p tsconfig.json",
      start: "node dist/server.js",
    },
  };

  if (options.database === "prisma") {
    pkg.scripts["prisma:generate"] = "prisma generate";
    pkg.scripts["prisma:migrate"] = "prisma migrate dev --name init";
    pkg.scripts["prisma:seed"] = "prisma db seed";
    pkg.prisma = {
      seed: "tsx prisma/seed.ts",
    };
  }

  return JSON.stringify(pkg, null, 2) + "\n";
}

function buildTsConfig() {
  return (
    [
      "{",
      '  "compilerOptions": {',
      '    "target": "ES2022",',
      '    "module": "CommonJS",',
      '    "moduleResolution": "Node",',
      '    "outDir": "dist",',
      '    "rootDir": "src",',
      '    "strict": true,',
      '    "esModuleInterop": true,',
      '    "skipLibCheck": true,',
      '    "forceConsistentCasingInFileNames": true,',
      '    "typeRoots": ["./src/types", "./node_modules/@types"]',
      "  },",
      '  "include": ["src"]',
      "}",
    ].join("\n") + "\n"
  );
}

function buildEnvExample(options) {
  const lines = [`PORT=${options.port}`, "NODE_ENV=development", `API_PREFIX=${options.apiPrefix}`];

  if (options.includeApiDocs) {
    lines.push("SWAGGER_ENABLED=true");
  }

  if (options.includeAuth) {
    lines.push("JWT_SECRET=super-secret-change-me");
    lines.push("SESSION_SECRET=session-secret-change-me");
    lines.push(`ACCESS_TOKEN_EXPIRES_IN=${options.accessTokenExpiresIn}`);
    lines.push(`RESET_TOKEN_EXPIRES_MINUTES=${options.resetTokenExpiresMinutes}`);
    lines.push("BRUTE_FORCE_MAX_ATTEMPTS=5");
    lines.push("BRUTE_FORCE_WINDOW_MINUTES=15");
  }

  if (options.includeAuditLog) {
    lines.push("AUDIT_LOG_ENABLED=true");
  }

  if (options.includeRedis) {
    lines.push("REDIS_URL=redis://127.0.0.1:6379");
  }

  if (options.database === "mongoose" || options.database === "prisma") {
    lines.push("MONGODB_URI=mongodb://127.0.0.1:27017/my_backend_api");
  }

  if (options.includeMQTT) {
    lines.push("MQTT_BROKER_URL=mqtt://test.mosquitto.org:1883");
  }

  if (options.includeNodemailer) {
    lines.push("SMTP_HOST=smtp.example.com");
    lines.push("SMTP_PORT=587");
    lines.push("SMTP_SECURE=false");
    lines.push("SMTP_USER=your-user");
    lines.push("SMTP_PASS=your-password");
    lines.push("SMTP_FROM=no-reply@example.com");
    lines.push("SMTP_REPLY_TO=support@example.com");
  }

  return lines.join("\n") + "\n";
}

function buildGeneratedReadme(options) {
  return (
    [
      "# Generated Express TypeScript API",
      "",
      "## Included options",
      `- API prefix: ${options.apiPrefix}`,
      `- Health endpoint: ${options.includeHealth ? "enabled" : "disabled"}`,
      `- Auth: ${options.includeAuth ? `${options.authMode} (${options.authEndpoints.join(", ")})` : "disabled"}`,
      `- Roles: ${options.includeAuth && options.authMode === "role" ? options.roles.join(", ") : "n/a"}`,
      `- Database: ${options.database}${options.database === "prisma" ? ` (${options.prismaVersion})` : ""}`,
      `- Socket.IO: ${options.includeSocketIO ? "enabled" : "disabled"}`,
      `- MQTT: ${options.includeMQTT ? "enabled" : "disabled"}`,
      `- Redis: ${options.includeRedis ? "enabled" : "disabled"}`,
      `- Nodemailer: ${options.includeNodemailer ? "enabled" : "disabled"}`,
      `- Zod validation: ${options.includeZod ? "enabled" : "disabled"}`,
      `- Swagger docs: ${options.includeApiDocs ? "enabled" : "disabled"}`,
      `- Docker files: ${options.includeDocker ? "enabled" : "disabled"}`,
      `- GitHub VPS workflow: ${options.includeGithubWorkflow ? "enabled" : "disabled"}`,
      `- Nodemon: ${options.includeNodemon ? "enabled" : "disabled"}`,
      "",
      "## Quick start",
      "",
      "1. Copy .env.example to .env and edit values.",
      "2. Run: npm install",
      "3. Run: npm run dev",
      "",
      "## Build and start",
      "",
      "- Build: npm run build",
      "- Start: npm start",
      "",
      "## Prisma note",
      "",
      "- Prisma client is not generated automatically.",
      "- Run this manually if needed: npx prisma generate",
    ].join("\n") + "\n"
  );
}

function buildHowToUseMd(options) {
  const lines = [
    "# Frontend Integration Guide",
    "",
    "This document explains how frontend apps can consume this API based on the options selected during scaffold.",
    "",
    "## Base URL",
    "",
    `- Base API path: ${options.apiPrefix}`,
    "- Local example: http://localhost:${PORT}".replace("${PORT}", String(options.port)),
    "",
    "## Request and Response Format",
    "",
    "All endpoints return a common response shape:",
    "",
    "```ts",
    "type ApiResponse<T = unknown> = {",
    "  success: boolean;",
    "  message: string;",
    "  data?: T;",
    "  errors?: string[];",
    "  code?: string;",
    "};",
    "```",
    "",
  ];

  if (!options.includeAuth) {
    lines.push("## Auth Status", "", "- Auth module is disabled in this scaffold.", "");
    return lines.join("\n") + "\n";
  }

  lines.push("## Auth Overview", "");

  if (options.authProvider === "custom") {
    const mechanismLabel =
      options.authMechanism === "jwt_refresh"
        ? "JWT + Refresh"
        : options.authMechanism === "session_only"
          ? "Session only (JWT yok)"
          : options.authMechanism === "session_jwt"
            ? "Session + JWT"
            : "Session + JWT + Refresh";
    lines.push(
      `- Auth system: Custom Auth`,
      `- Auth mode: ${options.authMode}`,
      `- Auth mechanism: ${mechanismLabel}`,
      ["session_only", "session_jwt", "session_jwt_refresh"].includes(options.authMechanism)
        ? `- Session storage: ${options.sessionStorage}`
        : "",
      `- Transport: ${options.authTransport}`,
      `- Enabled endpoints: ${options.authEndpoints.join(", ")}`,
      "",
    );

    if (options.authMechanism === "jwt_refresh") {
      lines.push(
        "### Pure JWT (Stateless)",
        "",
        "- Stateless authentication using JWT tokens",
        "- Access Token (short-lived): " + options.accessTokenExpiresIn,
        "- Refresh Token (long-lived): 7 days",
        "- No server-side session storage needed",
        "- Ideal for microservices and distributed systems",
        "",
        "**Flow:**",
        "1. Login → Get `token` + `refreshToken`",
        "2. Store `refreshToken` securely (localStorage/sessionStorage)",
        "3. Send `token` in Authorization header",
        "4. When token expires → Use `/auth/refresh` endpoint",
        "",
        "```http",
        "Authorization: Bearer <access_token>",
        "```",
        "",
      );
    } else if (options.authMechanism === "session_only") {
      lines.push(
        "### Session-Based Authentication",
        "",
        `- Stateful authentication using sessions`,
        `- Session storage: ${options.sessionStorage === "redis" ? "Redis (recommended for production)" : options.sessionStorage === "memory" ? "In-Memory (development only)" : "Database (Prisma/Mongoose)"}`,
        "- Token expires in: " + options.accessTokenExpiresIn,
        "- Sessions automatically managed on server",
        "",
        "**Flow:**",
        "1. Login → Session created and stored",
        "2. Session ID sent to client (httpOnly cookie if available)",
        "3. Every request validates session on server",
        "4. Logout → Session deleted",
        "",
      );

      if (options.sessionStorage === "redis") {
        lines.push(
          "**Redis Storage Benefits:**",
          "- Fast in-memory access",
          "- Easy scaling across servers",
          "- Automatic expiration",
          "- Production-ready",
          "",
        );
      } else if (options.sessionStorage === "memory") {
        lines.push(
          "⚠️ **Note:** In-Memory storage is for development only!",
          "- Sessions lost on server restart",
          "- Not suitable for production",
          "- Single server deployments only",
          "",
        );
      } else if (options.sessionStorage === "database") {
        lines.push(
          "**Database Storage:**",
          "- Sessions persisted in database",
          "- Works with Prisma/Mongoose",
          "- More reliable than memory",
          "- Slightly slower than Redis",
          "",
        );
      }
    } else if (options.authMechanism === "session_jwt") {
      lines.push(
        "### Session + JWT",
        "",
        "- JWT token ve server session birlikte doğrulanır",
        `- Session storage: ${options.sessionStorage === "redis" ? "Redis" : options.sessionStorage === "memory" ? "In-Memory" : "Database"}`,
        "- Refresh yoktur",
        "",
        "**Flow:**",
        "1. Login → `token` + Session",
        "2. Her istekte token + session doğrulanır",
        "3. Session silinirse erişim anında kesilir",
        "",
      );
    } else if (options.authMechanism === "session_jwt_refresh") {
      lines.push(
        "### Hybrid Authentication (JWT + Session)",
        "",
        `- Combines JWT and Session for maximum security`,
        `- Session storage: ${options.sessionStorage === "redis" ? "Redis" : options.sessionStorage === "memory" ? "In-Memory" : "Database"}`,
        "- Access Token: " + options.accessTokenExpiresIn,
        "- Refresh Token: 7 days",
        "",
        "**Benefits:**",
        "- JWT for stateless verification",
        "- Session for token introspection & revocation",
        "- Can revoke tokens immediately (unlike pure JWT)",
        "- Extra security layer",
        "",
        "**Flow:**",
        "1. Login → Get `token` + `refreshToken` + Session created",
        "2. Send token in Authorization header",
        "3. Server validates both token AND session",
        "4. Token can be immediately revoked via session",
        "5. Refresh token also validated against session",
        "",
      );
    }
  } else if (options.authProvider === "authjs") {
    lines.push(
      `- Auth system: AuthJS (@auth/express)`,
      `- Session strategy: JWT with httpOnly cookies`,
      `- Built-in endpoints: /signin, /session, /signout, /callback`,
      `- Custom endpoints: /signup`,
      "",
    );

    lines.push(
      "### AuthJS - Cookie-Based Flow",
      "",
      "- Authentication is handled via httpOnly cookies (secure by default)",
      "- No manual token management needed",
      "- Credentials must be enabled in frontend fetch requests",
      "- Session data available via /auth/session endpoint",
      "",
      "```ts",
      "// Enable cookies",
      "fetch(url, {",
      "  credentials: 'include',  // Important!",
      "  headers: { 'Content-Type': 'application/json' },",
      "})",
      "```",
      "",
    );
  }

  if (options.authProvider === "custom" && options.usesJwt) {
    lines.push(
      "## Access Token",
      "",
      "- Send access token in Authorization header:",
      "",
      "```http",
      "Authorization: Bearer <access_token>",
      "```",
      "",
    );
  }

  lines.push(
    "## Frontend Flows",
    "",
    "### Web App (Browser)",
    "",
    "- Keep access token in memory (not localStorage if possible).",
    "- For session/cookie mode, enable credentials in frontend client.",
    "- If CSRF is enabled in your project, send CSRF token header for protected mutations.",
    "",
  );

  lines.push(
    "### Mobile App",
    "",
    "- Keep tokens in secure storage (Keychain/Keystore).",
    "- Send refresh token via request body/header depending on backend mode.",
    "- Implement silent refresh before access token expires.",
    "",
  );

  lines.push("## Example Fetch Helper", "");

  if (options.authProvider === "custom") {
    if (options.authMechanism === "jwt_refresh") {
      lines.push(
        "```ts",
        "const API_BASE = 'http://localhost:" + String(options.port) + options.apiPrefix + "';",
        "let accessToken: string | null = null;",
        "let refreshToken: string | null = null;",
        "",
        "// Pure JWT - Bearer token in header",
        "export async function api<T>(path: string, init: RequestInit = {}) {",
        "  if (!accessToken) throw new Error('Not authenticated');",
        "",
        "  const headers = {",
        "    'Content-Type': 'application/json',",
        "    'Authorization': `Bearer ${accessToken}`,",
        "    ...(init.headers as Record<string, string> || {}),",
        "  };",
        "",
        "  const response = await fetch(`${API_BASE}${path}`, {",
        "    ...init,",
        "    headers,",
        "  });",
        "",
        "  if (response.status === 401 && refreshToken) {",
        "    // Token expired, try refresh",
        "    await refreshAccessToken();",
        "    return api<T>(path, init);  // Retry",
        "  }",
        "",
        "  const payload = await response.json();",
        "  if (!response.ok) throw payload;",
        "  return payload as T;",
        "}",
        "",
        "async function refreshAccessToken() {",
        "  const response = await fetch(`${API_BASE}/auth/refresh`, {",
        "    method: 'POST',",
        "    headers: { 'Content-Type': 'application/json' },",
        "    body: JSON.stringify({ refreshToken }),",
        "  });",
        "  const { data } = await response.json();",
        "  accessToken = data.token;",
        "}",
        "```",
        "",
      );
    } else if (options.authMechanism === "session_only") {
      lines.push(
        "```ts",
        "const API_BASE = 'http://localhost:" + String(options.port) + options.apiPrefix + "';",
        "",
        "// Session-based - cookies handled automatically",
        "export async function api<T>(path: string, init: RequestInit = {}) {",
        "  const response = await fetch(`${API_BASE}${path}`, {",
        "    ...init,",
        "    headers: {",
        "      'Content-Type': 'application/json',",
        "      ...(init.headers as Record<string, string> || {}),",
        "    },",
        "    credentials: 'include',  // Important: send session cookie",
        "  });",
        "",
        "  const payload = await response.json();",
        "  if (!response.ok) throw payload;",
        "  return payload as T;",
        "}",
        "```",
        "",
      );
    } else if (options.authMechanism === "session_jwt" || options.authMechanism === "session_jwt_refresh") {
      lines.push(
        "```ts",
        "const API_BASE = 'http://localhost:" + String(options.port) + options.apiPrefix + "';",
        "let accessToken: string | null = null;",
        "let refreshToken: string | null = null;",
        "",
        "// Hybrid - JWT in header + Session cookie validation",
        "export async function api<T>(path: string, init: RequestInit = {}) {",
        "  if (!accessToken) throw new Error('Not authenticated');",
        "",
        "  const headers = {",
        "    'Content-Type': 'application/json',",
        "    'Authorization': `Bearer ${accessToken}`,",
        "    ...(init.headers as Record<string, string> || {}),",
        "  };",
        "",
        "  const response = await fetch(`${API_BASE}${path}`, {",
        "    ...init,",
        "    headers,",
        "    credentials: 'include',  // Include session cookie",
        "  });",
        "",
        "  if (response.status === 401 && refreshToken) {",
        "    await refreshAccessToken();",
        "    return api<T>(path, init);  // Retry with new token",
        "  }",
        "",
        "  const payload = await response.json();",
        "  if (!response.ok) throw payload;",
        "  return payload as T;",
        "}",
        "",
        "async function refreshAccessToken() {",
        "  const response = await fetch(`${API_BASE}/auth/refresh`, {",
        "    method: 'POST',",
        "    headers: { 'Content-Type': 'application/json' },",
        "    body: JSON.stringify({ refreshToken }),",
        "    credentials: 'include',",
        "  });",
        "  const { data } = await response.json();",
        "  accessToken = data.token;",
        "}",
        "```",
        "",
      );
    }
  } else if (options.authProvider === "authjs") {
    lines.push(
      "```ts",
      "const API_BASE = 'http://localhost:" + String(options.port) + options.apiPrefix + "';",
      "",
      "// For AuthJS with httpOnly cookies",
      "export async function api<T>(path: string, init: RequestInit = {}) {",
      "  const response = await fetch(`${API_BASE}${path}`, {",
      "    ...init,",
      "    headers: {",
      "      'Content-Type': 'application/json',",
      "      ...(init.headers as Record<string, string> || {}),",
      "    },",
      "    credentials: 'include',  // Always include cookies",
      "  });",
      "",
      "  const payload = await response.json();",
      "  if (!response.ok) throw payload;",
      "  return payload as T;",
      "}",
      "```",
      "",
    );
  } else {
    lines.push(
      "```ts",
      "const API_BASE = 'http://localhost:" + String(options.port) + options.apiPrefix + "';",
      "",
      "export async function api<T>(path: string, init: RequestInit = {}, accessToken?: string) {",
      "  const headers: Record<string, string> = {",
      "    'Content-Type': 'application/json',",
      "    ...(init.headers as Record<string, string> || {}),",
      "  };",
      "",
      "  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;",
      "",
      "  const response = await fetch(`${API_BASE}${path}`, {",
      "    ...init,",
      "    headers,",
      "    credentials: 'include',",
      "  });",
      "",
      "  const payload = await response.json();",
      "  if (!response.ok) throw payload;",
      "  return payload as T;",
      "}",
      "```",
      "",
    );
  }

  if (options.authEndpoints.includes("register")) {
    lines.push("## Register", "");
    if (options.authProvider === "custom") {
      lines.push(
        "```ts",
        "await api('/auth/register', {",
        "  method: 'POST',",
        "  body: JSON.stringify({ email, password, role }),",
        "});",
        "```",
        "",
      );
    } else if (options.authProvider === "authjs") {
      lines.push(
        "```ts",
        "// Custom signup endpoint (not standard AuthJS)",
        "const response = await api('/auth/signup', {",
        "  method: 'POST',",
        "  body: JSON.stringify({ email, password, name }),",
        "  credentials: 'include',",
        "});",
        "",
        "// After signup, use /signin to authenticate",
        "```",
        "",
      );
    }
  }

  if (options.authEndpoints.includes("login")) {
    lines.push("## Login", "");
    if (options.authProvider === "custom") {
      if (options.usesJwt && options.usesRefresh) {
        lines.push(
          "```ts",
          "const loginResponse = await api<{ data: { token: string; refreshToken: string } }>('/auth/login', {",
          "  method: 'POST',",
          "  body: JSON.stringify({ email, password }),",
          "});",
          "",
          "const accessToken = loginResponse.data?.token;",
          "const refreshToken = loginResponse.data?.refreshToken;",
          "```",
          "",
          "## Refresh Token",
          "",
          "```ts",
          "const refreshResponse = await api<{ data: { token: string } }>('/auth/refresh', {",
          "  method: 'POST',",
          "  body: JSON.stringify({ refreshToken }),",
          "});",
          "const newAccessToken = refreshResponse.data?.token;",
          "```",
          "",
        );
      } else if (options.usesJwt) {
        lines.push(
          "```ts",
          "const loginResponse = await api<{ data: { token: string } }>('/auth/login', {",
          "  method: 'POST',",
          "  body: JSON.stringify({ email, password }),",
          "});",
          "const accessToken = loginResponse.data?.token;",
          "```",
          "",
        );
      } else {
        lines.push(
          "```ts",
          "const loginResponse = await api<{ data: { sessionToken: string } }>('/auth/login', {",
          "  method: 'POST',",
          "  body: JSON.stringify({ email, password }),",
          "});",
          "const sessionToken = loginResponse.data?.sessionToken;",
          "```",
          "",
        );
      }
    } else if (options.authProvider === "authjs") {
      lines.push(
        "```ts",
        "// AuthJS sign-in (uses CredentialsProvider)",
        "const response = await fetch('/api/auth/signin', {",
        "  method: 'POST',",
        "  headers: { 'Content-Type': 'application/json' },",
        "  body: JSON.stringify({",
        "    email: 'user@example.com',",
        "    password: 'password123',",
        "    redirect: false,  // Important for API calls",
        "  }),",
        "  credentials: 'include',  // Enable cookies",
        "});",
        "",
        "// Cookie is automatically set by browser",
        "```",
        "",
      );
    }
  }

  if (options.authEndpoints.includes("forgot-password")) {
    lines.push(
      "## Forgot Password",
      "",
      "```ts",
      "await api('/auth/forgot-password', {",
      "  method: 'POST',",
      "  body: JSON.stringify({ email }),",
      "});",
      "```",
      "",
    );
  }

  if (options.authEndpoints.includes("reset-password")) {
    lines.push(
      "## Reset Password",
      "",
      "```ts",
      "await api('/auth/reset-password', {",
      "  method: 'POST',",
      "  body: JSON.stringify({ token, newPassword }),",
      "});",
      "```",
      "",
    );
  }

  if (options.authEndpoints.includes("me")) {
    lines.push("## Current User", "");
    if (options.authProvider === "custom") {
      if (options.usesJwt) {
        lines.push(
          "```ts",
          "const me = await api('/auth/me', { method: 'GET' }, accessToken);",
          "console.log(me.data);",
          "```",
          "",
        );
      } else {
        lines.push(
          "```ts",
          "const me = await api('/auth/me', {",
          "  method: 'GET',",
          "  headers: { 'x-session-token': sessionToken },",
          "});",
          "console.log(me.data);",
          "```",
          "",
        );
      }
    } else if (options.authProvider === "authjs") {
      lines.push(
        "```ts",
        "// Get current session",
        "const response = await fetch('/api/auth/session', {",
        "  credentials: 'include',  // Include cookies",
        "});",
        "const session = await response.json();",
        "console.log(session?.user);  // { id, email, name, ... }",
        "```",
        "",
        "## Logout (AuthJS)",
        "",
        "```ts",
        "await fetch('/api/auth/signout', {",
        "  method: 'POST',",
        "  credentials: 'include',",
        "});",
        "// Cookie automatically cleared",
        "```",
        "",
      );
    } else {
      lines.push("```ts", "const me = await api('/auth/me', { method: 'GET' }, accessToken);", "```", "");
    }
  }

  if (options.includeApiDocs) {
    lines.push(
      "## Swagger Docs",
      "",
      "- Status: enabled",
      "- Runtime toggle: SWAGGER_ENABLED=true|false (.env)",
      `- UI endpoint: ${options.apiPrefix}/docs`,
      `- JSON endpoint: ${options.apiPrefix}/docs/json`,
      "- Use the UI to test endpoints quickly.",
      "",
    );
  } else {
    lines.push("## Swagger Docs", "", "- Status: disabled", "");
  }

  if (options.includeEmailVerification) {
    lines.push(
      "## Email Verification",
      "",
      "- Status: enabled",
      "- Register response can include verification info.",
      "- Verify endpoint: POST /auth/verify-email",
      "- Resend endpoint: POST /auth/resend-verification",
      "",
      "```ts",
      "await api('/auth/verify-email', {",
      "  method: 'POST',",
      "  body: JSON.stringify({ token }),",
      "});",
      "",
      "await api('/auth/resend-verification', {",
      "  method: 'POST',",
      "  body: JSON.stringify({ email }),",
      "});",
      "```",
      "",
    );
  } else {
    lines.push("## Email Verification", "", "- Status: disabled", "");
  }

  if (options.includeSoftDeleteUsers) {
    lines.push(
      "## Soft Delete Users (Sample Module)",
      "",
      "- Status: enabled",
      "- List users: GET /users",
      "- Soft delete: DELETE /users/:id",
      "- Restore user: POST /users/:id/restore",
      "- Include deleted users: GET /users?includeDeleted=true",
      "",
      "```ts",
      "await api('/users', { method: 'GET' }, accessToken);",
      "await api(`/users/${id}`, { method: 'DELETE' }, accessToken);",
      "await api(`/users/${id}/restore`, { method: 'POST' }, accessToken);",
      "```",
      "",
    );
  } else {
    lines.push("## Soft Delete Users (Sample Module)", "", "- Status: disabled", "");
  }

  if (options.includeI18nErrors) {
    lines.push(
      "## I18n Error Messages (TR/EN)",
      "",
      "- Status: enabled",
      "- Preferred language can be sent by x-lang or Accept-Language.",
      "- Supported values: tr, en (fallback: en).",
      "- Error code stays stable; only message is translated.",
      "",
      "```ts",
      "await fetch(`${API_BASE}/auth/login`, {",
      "  method: 'POST',",
      "  headers: { 'Content-Type': 'application/json', 'x-lang': 'tr' },",
      "  body: JSON.stringify({ email, password }),",
      "});",
      "```",
      "",
    );
  } else {
    lines.push("## I18n Error Messages (TR/EN)", "", "- Status: disabled", "");
  }

  lines.push(
    "## Token Expiry Configuration",
    "",
    `- Access token expiry: ${options.accessTokenExpiresIn}`,
    `- Reset token expiry (minutes): ${options.resetTokenExpiresMinutes}`,
    "",
  );

  lines.push("## Transport Notes", "");

  if (options.authProvider === "custom") {
    if (options.authMechanism === "jwt_refresh") {
      lines.push(
        "**Pure JWT (Stateless):**",
        "- Access Token sent in Authorization header",
        "- Refresh Token stored securely (sessionStorage/secure storage)",
        "- Implement token expiration checks on frontend",
        "- Tokens cannot be revoked (design limitation of JWT)",
        "- Perfect for SPA, mobile, and microservices",
        "- Scales well across multiple servers",
        "",
      );
    } else if (options.authMechanism === "session_only") {
      lines.push(
        "**Session-Based:**",
        "- Session ID managed by server (via cookie/header)",
        "- Immediate logout/revocation possible",
        "- Requires server-side session storage",
        `- Storage type: ${options.sessionStorage}`,
        "- Always include credentials: 'include' in fetch requests",
        "- Works well for traditional web apps",
        "",
      );
    } else if (options.authMechanism === "session_jwt" || options.authMechanism === "session_jwt_refresh") {
      lines.push(
        "**Hybrid (JWT + Session):**",
        "- Combines stateless JWT with stateful sessions",
        "- JWT in Authorization header for authorization",
        "- Session validates token and enables revocation",
        "- More secure but requires server resources",
        `- Session storage: ${options.sessionStorage}`,
        "- Include both token header AND credentials cookie",
        "",
      );
    }
  } else if (options.authProvider === "authjs") {
    lines.push(
      "- AuthJS uses httpOnly cookies (secure and cannot be accessed by JavaScript)",
      "- Always include credentials: 'include' in fetch/axios requests",
      "- No manual token management - browser handles everything",
      "- Cookies are automatically sent with every request",
      "- Works great for SPA, Next.js, React, Vue apps",
      "",
    );
  }

  return lines.join("\n") + "\n";
}

function buildServerTs(options) {
  const imports = [
    "import http from 'node:http';",
    "import { app } from './app';",
    "import { env } from './config/env';",
  ];

  if (options.database === "mongoose" || options.database === "prisma") {
    imports.push("import { connectDatabase } from './config/database';");
  }

  if (options.includeSocketIO) {
    imports.push("import { initSocket } from './socket/io';");
  }

  if (options.includeMQTT) {
    imports.push("import { connectMqtt } from './mqtt/client';");
  }

  const lines = [...imports, "", "async function bootstrap() {", "  try {"];

  if (options.database === "mongoose" || options.database === "prisma") {
    lines.push("    await connectDatabase();");
  }

  if (options.includeMQTT) {
    lines.push("    connectMqtt();");
  }

  lines.push("");
  lines.push("    const server = http.createServer(app);");

  if (options.includeSocketIO) {
    lines.push("    initSocket(server);");
  }

  lines.push(
    "    server.listen(env.PORT, () => {",
    "      console.log(`API running at http://localhost:${env.PORT}${env.API_PREFIX}`);",
    "    });",
    "  } catch (error) {",
    "    console.error('Failed to bootstrap server:', error);",
    "    process.exit(1);",
    "  }",
    "}",
    "",
    "bootstrap();",
    "",
  );

  return lines.join("\n");
}

function buildAppTs(options) {
  const imports = [
    "import express from 'express';",
    "import cors from 'cors';",
    "import helmet from 'helmet';",
    "import morgan from 'morgan';",
    "import { env } from './config/env';",
    "import { apiRouter } from './routes';",
    "import { errorHandler, notFoundHandler } from './middlewares/error.middleware';",
  ];

  if (options.includeI18nErrors) {
    imports.push("import { i18nMiddleware } from './middlewares/i18n.middleware';");
  }

  if (options.includeAuth && options.authProvider === "custom") {
    imports.push("import { sessionMiddleware } from './lib/session';");
  }

  if (options.includeZod) {
    imports.push("import { zodValidationErrorHandler } from './middlewares/validation.middleware';");
  }

  const lines = [
    ...imports,
    "",
    "export const app = express();",
    "",
    "app.use(helmet());",
    "app.use(cors());",
    "app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));",
    "app.use(express.json());",
  ];

  if (options.includeI18nErrors) {
    lines.push("app.use(i18nMiddleware);");
  }

  if (options.includeAuth && options.authProvider === "custom") {
    lines.push("app.use(sessionMiddleware);");
  }

  lines.push("", "app.use(env.API_PREFIX, apiRouter);", "", "app.use(notFoundHandler);");

  if (options.includeZod) {
    lines.push("app.use(zodValidationErrorHandler);");
  }

  lines.push("app.use(errorHandler);", "");

  return lines.join("\n");
}

function buildEnvTs(options) {
  const required = [];

  if (options.includeAuth) {
    if (options.usesJwt) required.push("JWT_SECRET");
    required.push("SESSION_SECRET", "ACCESS_TOKEN_EXPIRES_IN", "RESET_TOKEN_EXPIRES_MINUTES");
  }

  if (options.includeBruteforce) {
    required.push("BRUTE_FORCE_MAX_ATTEMPTS", "BRUTE_FORCE_WINDOW_MINUTES");
  }

  if (options.includeAuditLog) {
    required.push("AUDIT_LOG_ENABLED");
  }

  if (options.includeRedis) {
    required.push("REDIS_URL");
  }

  if (options.database === "mongoose" || options.database === "prisma") {
    required.push("MONGODB_URI");
  }

  if (options.includeMQTT) {
    required.push("MQTT_BROKER_URL");
  }

  if (options.includeNodemailer) {
    required.push("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM");
  }

  return [
    "import dotenv from 'dotenv';",
    "",
    "dotenv.config();",
    "",
    `const requiredVars = [${required.map((x) => `'${x}'`).join(", ")}] as const;`,
    "",
    "for (const key of requiredVars) {",
    "  if (!process.env[key]) {",
    "    throw new Error(`Missing required environment variable: ${key}`);",
    "  }",
    "}",
    "",
    "export const env = {",
    `  PORT: Number(process.env.PORT ?? ${options.port}),`,
    "  NODE_ENV: process.env.NODE_ENV ?? 'development',",
    `  API_PREFIX: process.env.API_PREFIX ?? '${options.apiPrefix}',`,
    options.includeApiDocs ? "  SWAGGER_ENABLED: process.env.SWAGGER_ENABLED !== 'false'," : "",
    options.includeAuth && options.usesJwt ? "  JWT_SECRET: process.env.JWT_SECRET ?? ''," : "",
    options.includeAuth ? "  SESSION_SECRET: process.env.SESSION_SECRET ?? ''," : "",
    options.includeAuth ? "  ACCESS_TOKEN_EXPIRES_IN: process.env.ACCESS_TOKEN_EXPIRES_IN ?? '1h'," : "",
    options.includeAuth
      ? "  RESET_TOKEN_EXPIRES_MINUTES: Number(process.env.RESET_TOKEN_EXPIRES_MINUTES ?? '15'),"
      : "",
    options.includeBruteforce ? "  BRUTE_FORCE_MAX_ATTEMPTS: Number(process.env.BRUTE_FORCE_MAX_ATTEMPTS ?? '5')," : "",
    options.includeBruteforce
      ? "  BRUTE_FORCE_WINDOW_MINUTES: Number(process.env.BRUTE_FORCE_WINDOW_MINUTES ?? '15'),"
      : "",
    options.includeAuditLog ? "  AUDIT_LOG_ENABLED: process.env.AUDIT_LOG_ENABLED === 'true'," : "",
    options.includeRedis ? "  REDIS_URL: process.env.REDIS_URL ?? ''," : "",
    options.database === "mongoose" || options.database === "prisma"
      ? "  MONGODB_URI: process.env.MONGODB_URI ?? '',"
      : "",
    options.includeMQTT ? "  MQTT_BROKER_URL: process.env.MQTT_BROKER_URL ?? ''," : "",
    options.includeNodemailer ? "  SMTP_HOST: process.env.SMTP_HOST ?? ''," : "",
    options.includeNodemailer ? "  SMTP_PORT: Number(process.env.SMTP_PORT ?? '587')," : "",
    options.includeNodemailer ? "  SMTP_SECURE: process.env.SMTP_SECURE === 'true'," : "",
    options.includeNodemailer ? "  SMTP_USER: process.env.SMTP_USER ?? ''," : "",
    options.includeNodemailer ? "  SMTP_PASS: process.env.SMTP_PASS ?? ''," : "",
    options.includeNodemailer ? "  SMTP_FROM: process.env.SMTP_FROM ?? ''," : "",
    options.includeNodemailer ? "  SMTP_REPLY_TO: process.env.SMTP_REPLY_TO ?? ''," : "",
    "};",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildRouteIndexTs(options) {
  const imports = ["import { Router } from 'express';"];
  imports.push("import { StatusCodes } from 'http-status-codes';");
  imports.push("import { createSuccessResponse } from '../lib/response';");
  if (options.includeApiDocs) {
    imports.push("import { env } from '../config/env';");
  }

  if (options.includeHealth) {
    imports.push("import { healthRouter } from './health.routes';");
  }

  if (options.includeAuth) {
    imports.push("import { authRouter } from './auth.routes';");
  }

  if (options.includeApiDocs) {
    imports.push("import { docsRouter } from './docs.routes';");
  }

  if (options.includeSoftDeleteUsers) {
    imports.push("import { usersRouter } from './users.routes';");
  }

  const lines = [...imports, "", "export const apiRouter = Router();", ""];

  if (options.includeHealth) {
    lines.push("apiRouter.use('/health', healthRouter);");
  }

  if (options.includeAuth) {
    lines.push("apiRouter.use('/auth', authRouter);");
  }

  if (options.includeApiDocs) {
    lines.push("if (env.SWAGGER_ENABLED) apiRouter.use('/docs', docsRouter);");
  }

  if (options.includeSoftDeleteUsers) {
    lines.push("apiRouter.use('/users', usersRouter);");
  }

  lines.push(
    "",
    "apiRouter.get('/', (_req, res) => {",
    "  res.status(StatusCodes.OK).json(createSuccessResponse('API is ready'));",
    "});",
    "",
  );

  return lines.join("\n");
}

function buildHealthControllerTs(options) {
  const lines = [
    "import { Request, Response } from 'express';",
    "import { StatusCodes } from 'http-status-codes';",
    "import { createSuccessResponse } from '../lib/response';",
  ];

  if (options.includeDetailedHealth) {
    lines.push("import { getHealthStatus } from '../services/health.service';");
  }

  lines.push("", "export async function healthController(_req: Request, res: Response) {");

  if (options.includeDetailedHealth) {
    lines.push("  const status = await getHealthStatus();");
    lines.push("  const checks = [status.db, status.redis, status.mqtt];");
    lines.push("  const healthy = checks.every((check) => check?.enabled === false || check?.ok === true);");
    lines.push("  const code = healthy ? StatusCodes.OK : StatusCodes.SERVICE_UNAVAILABLE;");
    lines.push(
      "  res.status(code).json(createSuccessResponse(healthy ? 'Service is healthy' : 'Service is unhealthy', status));",
    );
  } else {
    lines.push(
      "  res.status(StatusCodes.OK).json(createSuccessResponse('Service is healthy', { timestamp: new Date().toISOString() }));",
    );
  }

  lines.push("}", "");
  return lines.join("\n");
}

function buildHealthServiceTs(options) {
  return [
    options.database === "prisma"
      ? "import { prisma } from '../config/database';"
      : options.database === "mongoose"
        ? "import mongoose from 'mongoose';"
        : "",
    options.includeRedis ? "import { redisClient } from '../config/redis';" : "",
    options.includeMQTT ? "import { isMqttConnected } from '../mqtt/client';" : "",
    "",
    "export async function getHealthStatus() {",
    "  const db = await checkDatabase();",
    options.includeRedis ? "  const redis = await checkRedis();" : "  const redis = { enabled: false };",
    options.includeMQTT ? "  const mqtt = await checkMqtt();" : "  const mqtt = { enabled: false };",
    "  return {",
    "    timestamp: new Date().toISOString(),",
    "    db,",
    "    redis,",
    "    mqtt,",
    "  };",
    "}",
    "",
    "async function checkDatabase() {",
    options.database === "prisma"
      ? "  try { await prisma.$runCommandRaw({ ping: 1 }); return { ok: true }; } catch (error) { return { ok: false, error: String(error) }; }"
      : options.database === "mongoose"
        ? "  return { ok: mongoose.connection.readyState === 1, state: mongoose.connection.readyState };"
        : "  return { enabled: false };",
    "}",
    "",
    "async function checkRedis() {",
    options.includeRedis
      ? "  try { await redisClient.ping(); return { ok: true }; } catch (error) { return { ok: false, error: String(error) }; }"
      : "  return { enabled: false };",
    "}",
    "",
    "async function checkMqtt() {",
    options.includeMQTT
      ? "  try { return { ok: isMqttConnected() }; } catch (error) { return { ok: false, error: String(error) }; }"
      : "  return { enabled: false };",
    "}",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildHealthRoutesTs() {
  return [
    "import { Router } from 'express';",
    "import { healthController } from '../controllers/health.controller';",
    "",
    "export const healthRouter = Router();",
    "healthRouter.get('/', healthController);",
    "",
  ].join("\n");
}

function buildAuthRepositoryTs(options) {
  const isRoleMode = options.authMode === "role";
  if (!options.includeAuth) {
    return [
      "export type UserRecord = {",
      "  id: string;",
      "  email: string;",
      "  passwordHash: string;",
      isRoleMode ? "  role: string;" : "",
      "  emailVerifiedAt: Date | null;",
      "};",
      "",
      "export type SessionRecord = {",
      "  id: string;",
      "  userId: string;",
      "  accessToken: string;",
      "  expiresAt: Date;",
      "  createdAt: Date;",
      "};",
      "",
      isRoleMode
        ? "export async function createUser(_input: { email: string; passwordHash: string; role: string }) { return null; }"
        : "export async function createUser(_input: { email: string; passwordHash: string }) { return null; }",
      "export async function getUserByEmail(_email: string) { return null; }",
      "export async function saveResetTokenWithExpiry(_email: string, _token: string, _expiresAt: Date) { return; }",
      "export async function consumeResetToken(_token: string) { return null; }",
      "export async function updateUserPassword(_email: string, _passwordHash: string) { return null; }",
      isRoleMode ? "export async function updateUserRole(_email: string, _role: string) { return null; }" : "",
      "export async function markEmailVerified(_email: string) { return null; }",
      "export function saveEmailVerificationToken(_email: string, _token: string, _expiresAt: Date) { return; }",
      "export function consumeEmailVerificationToken(_token: string) { return null; }",
      "export async function saveSession(_input: Omit<SessionRecord, 'id' | 'createdAt'>) { return null; }",
      "export async function saveSessionToken(_userId: string, _sessionToken: string, _expiresAt: Date) { return null; }",
      "export async function getSessionByToken(_accessToken: string) { return null; }",
      "export async function listUsers() { return []; }",
      "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (options.database === "prisma") {
    return [
      "import { prisma } from '../config/database';",
      "",
      "export type UserRecord = {",
      "  id: string;",
      "  email: string;",
      "  passwordHash: string;",
      isRoleMode ? "  role: string;" : "",
      "  emailVerifiedAt: Date | null;",
      "};",
      "",
      "export type SessionRecord = {",
      "  id: string;",
      "  userId: string;",
      "  accessToken: string;",
      "  expiresAt: Date;",
      "  createdAt: Date;",
      "};",
      "",
      options.includeEmailVerification
        ? "type EmailVerificationRecord = { email: string; token: string; expiresAt: Date };"
        : "",
      options.includeEmailVerification
        ? "const emailVerificationTokens = new Map<string, EmailVerificationRecord>();"
        : "",
      "",
      isRoleMode
        ? "function toUserRecord(user: { id: string; email: string; passwordHash: string; role: string; emailVerified: Date | null }): UserRecord {"
        : "function toUserRecord(user: { id: string; email: string; passwordHash: string; emailVerified: Date | null }): UserRecord {",
      "  return {",
      "    id: user.id,",
      "    email: user.email,",
      "    passwordHash: user.passwordHash,",
      isRoleMode ? "    role: user.role," : "",
      "    emailVerifiedAt: user.emailVerified,",
      "  };",
      "}",
      "",
      isRoleMode
        ? "export async function createUser(input: { email: string; passwordHash: string; role: string }) {"
        : "export async function createUser(input: { email: string; passwordHash: string }) {",
      "  const email = input.email.toLowerCase();",
      "  const existing = await prisma.user.findUnique({ where: { email } });",
      "  if (existing) return null;",
      isRoleMode && options.includeRolePermissions
        ? "  const created = await prisma.user.create({ data: { email, passwordHash: input.passwordHash, role: { connect: { name: input.role } } }, select: { id: true, email: true, passwordHash: true, emailVerified: true, role: { select: { name: true } } } });"
        : isRoleMode
          ? "  const created = await prisma.user.create({ data: { email, passwordHash: input.passwordHash, role: input.role }, select: { id: true, email: true, passwordHash: true, emailVerified: true, role: true } });"
          : "  const created = await prisma.user.create({ data: { email, passwordHash: input.passwordHash }, select: { id: true, email: true, passwordHash: true, emailVerified: true } });",
      isRoleMode && options.includeRolePermissions
        ? "  return toUserRecord({ id: created.id, email: created.email, passwordHash: created.passwordHash, emailVerified: created.emailVerified, role: created.role.name });"
        : isRoleMode
          ? "  return toUserRecord({ id: created.id, email: created.email, passwordHash: created.passwordHash, emailVerified: created.emailVerified, role: created.role });"
          : "  return toUserRecord({ id: created.id, email: created.email, passwordHash: created.passwordHash, emailVerified: created.emailVerified });",
      "}",
      "",
      "export async function getUserByEmail(email: string) {",
      isRoleMode && options.includeRolePermissions
        ? "  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true, email: true, passwordHash: true, emailVerified: true, role: { select: { name: true } } } });"
        : isRoleMode
          ? "  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true, email: true, passwordHash: true, emailVerified: true, role: true } });"
          : "  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true, email: true, passwordHash: true, emailVerified: true } });",
      "  if (!user) return null;",
      isRoleMode && options.includeRolePermissions
        ? "  return toUserRecord({ id: user.id, email: user.email, passwordHash: user.passwordHash, emailVerified: user.emailVerified, role: user.role.name });"
        : isRoleMode
          ? "  return toUserRecord({ id: user.id, email: user.email, passwordHash: user.passwordHash, emailVerified: user.emailVerified, role: user.role });"
          : "  return toUserRecord({ id: user.id, email: user.email, passwordHash: user.passwordHash, emailVerified: user.emailVerified });",
      "}",
      "",
      "export async function saveResetTokenWithExpiry(email: string, token: string, expiresAt: Date) {",
      "  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true } });",
      "  if (!user) return;",
      "  await prisma.passwordResetToken.create({ data: { token, userId: user.id, expiresAt } });",
      "}",
      "",
      "export async function consumeResetToken(token: string) {",
      "  const record = await prisma.passwordResetToken.findUnique({",
      "    where: { token },",
      "    select: { id: true, expiresAt: true, user: { select: { email: true } } },",
      "  });",
      "  if (!record) return null;",
      "  if (record.expiresAt.getTime() < Date.now()) {",
      "    await prisma.passwordResetToken.delete({ where: { id: record.id } });",
      "    return null;",
      "  }",
      "  await prisma.passwordResetToken.delete({ where: { id: record.id } });",
      "  return record.user.email;",
      "}",
      "",
      "export async function updateUserPassword(email: string, passwordHash: string) {",
      isRoleMode && options.includeRolePermissions
        ? "  const updated = await prisma.user.update({ where: { email: email.toLowerCase() }, data: { passwordHash }, select: { id: true, email: true, passwordHash: true, emailVerified: true, role: { select: { name: true } } } }).catch(() => null);"
        : isRoleMode
          ? "  const updated = await prisma.user.update({ where: { email: email.toLowerCase() }, data: { passwordHash }, select: { id: true, email: true, passwordHash: true, emailVerified: true, role: true } }).catch(() => null);"
          : "  const updated = await prisma.user.update({ where: { email: email.toLowerCase() }, data: { passwordHash }, select: { id: true, email: true, passwordHash: true, emailVerified: true } }).catch(() => null);",
      "  if (!updated) return null;",
      isRoleMode && options.includeRolePermissions
        ? "  return toUserRecord({ id: updated.id, email: updated.email, passwordHash: updated.passwordHash, emailVerified: updated.emailVerified, role: updated.role.name });"
        : isRoleMode
          ? "  return toUserRecord({ id: updated.id, email: updated.email, passwordHash: updated.passwordHash, emailVerified: updated.emailVerified, role: updated.role });"
          : "  return toUserRecord({ id: updated.id, email: updated.email, passwordHash: updated.passwordHash, emailVerified: updated.emailVerified });",
      "}",
      "",
      isRoleMode ? "export async function updateUserRole(email: string, role: string) {" : "",
      isRoleMode
        ? options.includeRolePermissions
          ? "  const updated = await prisma.user.update({ where: { email: email.toLowerCase() }, data: { role: { connect: { name: role } } }, select: { id: true, email: true, passwordHash: true, emailVerified: true, role: { select: { name: true } } } }).catch(() => null);"
          : "  const updated = await prisma.user.update({ where: { email: email.toLowerCase() }, data: { role }, select: { id: true, email: true, passwordHash: true, emailVerified: true, role: true } }).catch(() => null);"
        : "",
      isRoleMode ? "  if (!updated) return null;" : "",
      isRoleMode
        ? options.includeRolePermissions
          ? "  return toUserRecord({ id: updated.id, email: updated.email, passwordHash: updated.passwordHash, emailVerified: updated.emailVerified, role: updated.role.name });"
          : "  return toUserRecord({ id: updated.id, email: updated.email, passwordHash: updated.passwordHash, emailVerified: updated.emailVerified, role: updated.role });"
        : "",
      isRoleMode ? "}" : "",
      "",
      options.includeEmailVerification
        ? "export function saveEmailVerificationToken(email: string, token: string, expiresAt: Date) {"
        : "",
      options.includeEmailVerification
        ? "  emailVerificationTokens.set(email.toLowerCase(), { email: email.toLowerCase(), token, expiresAt });"
        : "",
      options.includeEmailVerification ? "}" : "",
      "",
      options.includeEmailVerification ? "export function consumeEmailVerificationToken(token: string) {" : "",
      options.includeEmailVerification ? "  for (const [email, record] of emailVerificationTokens.entries()) {" : "",
      options.includeEmailVerification ? "    if (record.token === token) {" : "",
      options.includeEmailVerification ? "      if (record.expiresAt.getTime() < Date.now()) {" : "",
      options.includeEmailVerification ? "        emailVerificationTokens.delete(email);" : "",
      options.includeEmailVerification ? "        return null;" : "",
      options.includeEmailVerification ? "      }" : "",
      options.includeEmailVerification ? "      emailVerificationTokens.delete(email);" : "",
      options.includeEmailVerification ? "      return email;" : "",
      options.includeEmailVerification ? "    }" : "",
      options.includeEmailVerification ? "  }" : "",
      options.includeEmailVerification ? "  return null;" : "",
      options.includeEmailVerification ? "}" : "",
      "",
      options.includeEmailVerification ? "export async function markEmailVerified(email: string) {" : "",
      options.includeEmailVerification
        ? isRoleMode && options.includeRolePermissions
          ? "  const updated = await prisma.user.update({ where: { email: email.toLowerCase() }, data: { emailVerified: new Date() }, select: { id: true, email: true, passwordHash: true, emailVerified: true, role: { select: { name: true } } } }).catch(() => null);"
          : isRoleMode
            ? "  const updated = await prisma.user.update({ where: { email: email.toLowerCase() }, data: { emailVerified: new Date() }, select: { id: true, email: true, passwordHash: true, emailVerified: true, role: true } }).catch(() => null);"
            : "  const updated = await prisma.user.update({ where: { email: email.toLowerCase() }, data: { emailVerified: new Date() }, select: { id: true, email: true, passwordHash: true, emailVerified: true } }).catch(() => null);"
        : "",
      options.includeEmailVerification ? "  if (!updated) return null;" : "",
      options.includeEmailVerification
        ? isRoleMode && options.includeRolePermissions
          ? "  return toUserRecord({ id: updated.id, email: updated.email, passwordHash: updated.passwordHash, emailVerified: updated.emailVerified, role: updated.role.name });"
          : isRoleMode
            ? "  return toUserRecord({ id: updated.id, email: updated.email, passwordHash: updated.passwordHash, emailVerified: updated.emailVerified, role: updated.role });"
            : "  return toUserRecord({ id: updated.id, email: updated.email, passwordHash: updated.passwordHash, emailVerified: updated.emailVerified });"
        : "",
      options.includeEmailVerification ? "}" : "",
      "",
      "export async function saveSession(input: Omit<SessionRecord, 'id' | 'createdAt'>) {",
      "  return prisma.session.create({",
      "    data: {",
      "      userId: input.userId,",
      "      accessToken: input.accessToken,",
      "      expiresAt: input.expiresAt,",
      "    },",
      "    select: { id: true, userId: true, accessToken: true, expiresAt: true, createdAt: true },",
      "  });",
      "}",
      "",
      "export async function saveSessionToken(userId: string, sessionToken: string, expiresAt: Date) {",
      "  return saveSession({ userId, accessToken: sessionToken, expiresAt });",
      "}",
      "",
      "export async function getSessionByToken(accessToken: string) {",
      "  return prisma.session.findUnique({",
      "    where: { accessToken },",
      "    select: { id: true, userId: true, accessToken: true, expiresAt: true, createdAt: true },",
      "  });",
      "}",
      "",
      "export async function listUsers() {",
      isRoleMode && options.includeRolePermissions
        ? "  const users = await prisma.user.findMany({ select: { id: true, email: true, passwordHash: true, emailVerified: true, role: { select: { name: true } } } });"
        : isRoleMode
          ? "  const users = await prisma.user.findMany({ select: { id: true, email: true, passwordHash: true, emailVerified: true, role: true } });"
          : "  const users = await prisma.user.findMany({ select: { id: true, email: true, passwordHash: true, emailVerified: true } });",
      isRoleMode && options.includeRolePermissions
        ? "  return users.map((user) => toUserRecord({ id: user.id, email: user.email, passwordHash: user.passwordHash, emailVerified: user.emailVerified, role: user.role.name }));"
        : isRoleMode
          ? "  return users.map((user) => toUserRecord({ id: user.id, email: user.email, passwordHash: user.passwordHash, emailVerified: user.emailVerified, role: user.role }));"
          : "  return users.map((user) => toUserRecord({ id: user.id, email: user.email, passwordHash: user.passwordHash, emailVerified: user.emailVerified }));",
      "}",
      "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  const lines = [
    "import { v4 as uuidv4 } from 'uuid';",
    "",
    "export type UserRecord = {",
    "  id: string;",
    "  email: string;",
    "  passwordHash: string;",
    isRoleMode ? "  role: string;" : "",
    "  emailVerifiedAt: Date | null;",
    "};",
    "",
    "export type SessionRecord = {",
    "  id: string;",
    "  userId: string;",
    "  accessToken: string;",
    "  expiresAt: Date;",
    "  createdAt: Date;",
    "};",
    "",
    "type ResetTokenRecord = {",
    "  email: string;",
    "  token: string;",
    "  expiresAt: Date;",
    "};",
    options.includeEmailVerification
      ? "type EmailVerificationRecord = { email: string; token: string; expiresAt: Date };"
      : "",
    "",
    "const users = new Map<string, UserRecord>();",
    "const resetTokens = new Map<string, ResetTokenRecord>();",
    options.includeEmailVerification
      ? "const emailVerificationTokens = new Map<string, EmailVerificationRecord>();"
      : "",
    "const sessions = new Map<string, SessionRecord>();",
    "",
    isRoleMode
      ? "export function createUser(input: { email: string; passwordHash: string; role: string }) {"
      : "export function createUser(input: { email: string; passwordHash: string }) {",
    "  const existing = users.get(input.email.toLowerCase());",
    "  if (existing) return null;",
    "  const created: UserRecord = { id: uuidv4(), emailVerifiedAt: null, ...input, email: input.email.toLowerCase() };",
    "  users.set(created.email, created);",
    "  return created;",
    "}",
    "",
    "export function getUserByEmail(email: string) {",
    "  return users.get(email.toLowerCase()) ?? null;",
    "}",
    "",
    "export function saveResetToken(email: string, token: string) {",
    "  const expiresAt = new Date(Date.now() + 1000 * 60 * 15);",
    "  resetTokens.set(email.toLowerCase(), { email: email.toLowerCase(), token, expiresAt });",
    "}",
    "",
    "export function saveResetTokenWithExpiry(email: string, token: string, expiresAt: Date) {",
    "  resetTokens.set(email.toLowerCase(), { email: email.toLowerCase(), token, expiresAt });",
    "}",
    "",
    "export function consumeResetToken(token: string) {",
    "  for (const [email, record] of resetTokens.entries()) {",
    "    if (record.token === token) {",
    "      if (record.expiresAt.getTime() < Date.now()) {",
    "        resetTokens.delete(email);",
    "        return null;",
    "      }",
    "      resetTokens.delete(email);",
    "      return email;",
    "    }",
    "  }",
    "  return null;",
    "}",
    "",
    "export function updateUserPassword(email: string, passwordHash: string) {",
    "  const user = users.get(email.toLowerCase());",
    "  if (!user) return null;",
    "  const updated: UserRecord = { ...user, passwordHash };",
    "  users.set(updated.email, updated);",
    "  return updated;",
    "}",
    "",
    isRoleMode ? "export function updateUserRole(email: string, role: string) {" : "",
    isRoleMode ? "  const user = users.get(email.toLowerCase());" : "",
    isRoleMode ? "  if (!user) return null;" : "",
    isRoleMode ? "  const updated: UserRecord = { ...user, role };" : "",
    isRoleMode ? "  users.set(updated.email, updated);" : "",
    isRoleMode ? "  return updated;" : "",
    isRoleMode ? "}" : "",
    "",
    options.includeEmailVerification ? "export function markEmailVerified(email: string) {" : "",
    options.includeEmailVerification ? "  const user = users.get(email.toLowerCase());" : "",
    options.includeEmailVerification ? "  if (!user) return null;" : "",
    options.includeEmailVerification ? "  const updated: UserRecord = { ...user, emailVerifiedAt: new Date() };" : "",
    options.includeEmailVerification ? "  users.set(updated.email, updated);" : "",
    options.includeEmailVerification ? "  return updated;" : "",
    options.includeEmailVerification ? "}" : "",
    "",
    options.includeEmailVerification
      ? "export function saveEmailVerificationToken(email: string, token: string, expiresAt: Date) {"
      : "",
    options.includeEmailVerification
      ? "  emailVerificationTokens.set(email.toLowerCase(), { email: email.toLowerCase(), token, expiresAt });"
      : "",
    options.includeEmailVerification ? "}" : "",
    "",
    options.includeEmailVerification ? "export function consumeEmailVerificationToken(token: string) {" : "",
    options.includeEmailVerification ? "  for (const [email, record] of emailVerificationTokens.entries()) {" : "",
    options.includeEmailVerification ? "    if (record.token === token) {" : "",
    options.includeEmailVerification ? "      if (record.expiresAt.getTime() < Date.now()) {" : "",
    options.includeEmailVerification ? "        emailVerificationTokens.delete(email);" : "",
    options.includeEmailVerification ? "        return null;" : "",
    options.includeEmailVerification ? "      }" : "",
    options.includeEmailVerification ? "      emailVerificationTokens.delete(email);" : "",
    options.includeEmailVerification ? "      return email;" : "",
    options.includeEmailVerification ? "    }" : "",
    options.includeEmailVerification ? "  }" : "",
    options.includeEmailVerification ? "  return null;" : "",
    options.includeEmailVerification ? "}" : "",
    "",
    "",
    "export function saveSession(input: Omit<SessionRecord, 'id' | 'createdAt'>) {",
    "  const created: SessionRecord = {",
    "    id: uuidv4(),",
    "    createdAt: new Date(),",
    "    ...input,",
    "  };",
    "  sessions.set(created.accessToken, created);",
    "  return created;",
    "}",
    "",
    "export function saveSessionToken(userId: string, sessionToken: string, expiresAt: Date) {",
    "  return saveSession({ userId, accessToken: sessionToken, expiresAt });",
    "}",
    "",
    "export function getSessionByToken(accessToken: string) {",
    "  return sessions.get(accessToken) ?? null;",
    "}",
    "",
    "export function listUsers() {",
    "  return [...users.values()];",
    "}",
    "",
  ];

  return lines.filter(Boolean).join("\n");
}

function buildAuthServiceTs(options) {
  if (!options.includeAuth) {
    return [
      "export function generateToken(_payload: { sub: string; email: string; role: string }) {",
      "  throw new Error('Auth module is disabled');",
      "}",
      "",
      "export async function registerUser(_email: string, _password: string, _role?: string) { throw new Error('Auth module is disabled'); }",
      "export async function loginUser(_email: string, _password: string) { throw new Error('Auth module is disabled'); }",
      "export async function verifyEmail(_token: string) { throw new Error('Auth module is disabled'); }",
      "export async function resendVerification(_email: string) { throw new Error('Auth module is disabled'); }",
      "export function verifyToken(_token: string) { throw new Error('Auth module is disabled'); }",
      "export async function validateSessionByToken(_token: string) { return null; }",
      "export async function forgotPassword(_email: string) { throw new Error('Auth module is disabled'); }",
      "export async function resetPassword(_token: string, _newPassword: string) { throw new Error('Auth module is disabled'); }",
      "export async function changeUserRole(_email: string, _newRole: string) { throw new Error('Auth module is disabled'); }",
      "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  const defaultRole =
    options.authMode === "role"
      ? options.roles.includes("user")
        ? "user"
        : options.roles[options.roles.length - 1]
      : "user";
  const isRoleMode = options.authMode === "role";
  const includes = new Set(options.authEndpoints);
  const usesJwt = Boolean(options.usesJwt);
  const usesSession = Boolean(options.usesSession);
  const usesRefresh = Boolean(options.usesRefresh);
  const hasPrismaRoleValidation = isRoleMode && options.database === "prisma" && options.includeRolePermissions;
  const hasMongooseRoleValidation = isRoleMode && options.database === "mongoose";

  return [
    "import bcrypt from 'bcryptjs';",
    usesJwt ? "import jwt from 'jsonwebtoken';" : "",
    "import { v4 as uuidv4 } from 'uuid';",
    "import { env } from '../config/env';",
    hasPrismaRoleValidation ? "import { prisma } from '../config/database';" : "",
    hasMongooseRoleValidation ? "import { roleExists } from '../repositories/role.repository';" : "",
    "import {",
    options.includeEmailVerification ? "  consumeEmailVerificationToken," : "",
    "  consumeResetToken,",
    "  createUser,",
    "  getSessionByToken,",
    "  getUserByEmail,",
    options.includeEmailVerification ? "  markEmailVerified," : "",
    options.includeEmailVerification ? "  saveEmailVerificationToken," : "",
    "  saveResetTokenWithExpiry,",
    usesSession ? (usesJwt ? "  saveSession," : "  saveSessionToken,") : "",
    isRoleMode && includes.has("change-role") ? "  updateUserRole," : "",
    "  updateUserPassword,",
    isRoleMode && includes.has("change-role") ? "  listUsers," : "",
    "  type UserRecord,",
    "} from '../repositories/auth.repository';",
    "import { getSessionFromRedis, persistSessionToRedis } from '../repositories/session.repository';",
    options.includeNodemailer ? "import { sendMail } from '../lib/mailer';" : "",
    options.includeAuditLog ? "import { logAuditEvent } from '../services/audit.service';" : "",
    "",
    isRoleMode ? `const DEFAULT_ROLE = '${defaultRole}';` : "",
    "",
    "function toPublicUser(user: UserRecord) {",
    isRoleMode
      ? "  return { id: user.id, email: user.email, role: user.role };"
      : "  return { id: user.id, email: user.email };",
    "}",
    "",
    isRoleMode ? "async function assertRoleExists(role: string) {" : "",
    isRoleMode
      ? hasPrismaRoleValidation
        ? "  const found = await prisma.role.findUnique({ where: { name: role } });"
        : hasMongooseRoleValidation
          ? "  const found = await roleExists(role);"
          : "  const found = true;"
      : "",
    isRoleMode ? "  if (!found) throw new Error('Role is not allowed');" : "",
    isRoleMode ? "}" : "",
    "",
    "function parseDurationToMs(duration: string): number {",
    "  const value = Number(duration.slice(0, -1));",
    "  const unit = duration.slice(-1);",
    "  if (!Number.isFinite(value) || value <= 0) return 60 * 60 * 1000;",
    "  if (unit === 'm') return value * 60 * 1000;",
    "  if (unit === 'h') return value * 60 * 60 * 1000;",
    "  if (unit === 'd') return value * 24 * 60 * 60 * 1000;",
    "  return 60 * 60 * 1000;",
    "}",
    "",
    usesJwt ? "export function generateToken(payload: { sub: string; email: string; role: string }) {" : "",
    usesJwt ? "  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.ACCESS_TOKEN_EXPIRES_IN });" : "",
    usesJwt ? "}" : "",
    usesJwt ? "" : "",
    "export async function registerUser(email: string, password: string, role?: string) {",
    isRoleMode ? "  const targetRole = role || DEFAULT_ROLE;" : "",
    isRoleMode ? "  await assertRoleExists(targetRole);" : "",
    "  const passwordHash = await bcrypt.hash(password, 10);",
    isRoleMode
      ? "  const created = await createUser({ email, passwordHash, role: targetRole });"
      : "  const created = await createUser({ email, passwordHash });",
    '  if (!created) throw new Error("User already exists");',
    options.includeEmailVerification ? "  const verificationToken = uuidv4();" : "",
    options.includeEmailVerification
      ? "  saveEmailVerificationToken(created.email, verificationToken, new Date(Date.now() + 1000 * 60 * 60));"
      : "",
    options.includeEmailVerification && options.includeNodemailer
      ? '  await sendMail(created.email, "Verify email", `Verification token: ${verificationToken}`);'
      : "",
    options.includeEmailVerification
      ? `  return { ...toPublicUser(created), emailVerified: false, verificationRequired: true${options.includeNodemailer ? "" : ", verificationToken"} };`
      : "",
    !options.includeEmailVerification ? "  return toPublicUser(created);" : "",
    "}",
    "",
    "export async function loginUser(email: string, password: string) {",
    "  const user = await getUserByEmail(email);",
    '  if (!user) throw new Error("Invalid credentials");',
    options.includeEmailVerification ? "  if (!user.emailVerifiedAt) throw new Error('Email is not verified');" : "",
    "  const ok = await bcrypt.compare(password, user.passwordHash);",
    '  if (!ok) throw new Error("Invalid credentials");',
    "",
    usesJwt
      ? `  const token = generateToken({ sub: user.id, email: user.email, role: ${isRoleMode ? "user.role" : "'user'"} });`
      : "  const sessionToken = uuidv4();",
    usesRefresh
      ? "  const refreshToken = jwt.sign({ sub: user.id, email: user.email }, env.JWT_SECRET, { expiresIn: '7d' });"
      : "",
    "  const expiresAt = new Date(Date.now() + parseDurationToMs(env.ACCESS_TOKEN_EXPIRES_IN));",
    usesSession && usesJwt
      ? "  const session = await saveSession({ userId: user.id, accessToken: token, expiresAt });"
      : usesSession
        ? "  const session = await saveSessionToken(user.id, sessionToken, expiresAt);"
        : "  const session = null;",
    usesSession && options.includeRedis ? "  await persistSessionToRedis({" : "",
    usesSession && options.includeRedis ? "    id: session.id," : "",
    usesSession && options.includeRedis ? "    userId: session.userId," : "",
    usesSession && options.includeRedis ? "    accessToken: session.accessToken," : "",
    usesSession && options.includeRedis && isRoleMode ? "    role: user.role," : "",
    usesSession && options.includeRedis ? "    expiresAt: session.expiresAt.toISOString()," : "",
    usesSession && options.includeRedis ? "  });" : "",
    options.includeAuditLog ? "  await logAuditEvent({ event: 'login', userId: user.id, email: user.email });" : "",
    `  return { ${usesJwt ? "token" : "sessionToken"}${usesRefresh ? ", refreshToken" : ""}, user: toPublicUser(user), sessionId: session?.id ?? null };`,
    "}",
    "",
    options.includeEmailVerification ? "export async function verifyEmail(token: string) {" : "",
    options.includeEmailVerification ? "  const email = consumeEmailVerificationToken(token);" : "",
    options.includeEmailVerification ? "  if (!email) throw new Error('Invalid or expired verification token');" : "",
    options.includeEmailVerification ? "  const user = await markEmailVerified(email);" : "",
    options.includeEmailVerification ? "  if (!user) throw new Error('User not found');" : "",
    options.includeEmailVerification
      ? "  return { id: user.id, email: user.email, emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null };"
      : "",
    options.includeEmailVerification ? "}" : "",
    "",
    options.includeEmailVerification ? "export async function resendVerification(email: string) {" : "",
    options.includeEmailVerification ? "  const user = await getUserByEmail(email);" : "",
    options.includeEmailVerification
      ? "  if (!user) return { message: 'If account exists, verification was sent' };"
      : "",
    options.includeEmailVerification ? "  if (user.emailVerifiedAt) return { message: 'Email already verified' };" : "",
    options.includeEmailVerification ? "  const token = uuidv4();" : "",
    options.includeEmailVerification
      ? "  saveEmailVerificationToken(user.email, token, new Date(Date.now() + 1000 * 60 * 60));"
      : "",
    options.includeEmailVerification && options.includeNodemailer
      ? '  await sendMail(user.email, "Verify email", `Verification token: ${token}`);'
      : "",
    options.includeEmailVerification
      ? `  return { message: 'Verification sent'${options.includeNodemailer ? "" : ", token"} };`
      : "",
    options.includeEmailVerification ? "}" : "",
    "",
    usesJwt ? "export function verifyToken(token: string) {" : "",
    usesJwt ? "  return jwt.verify(token, env.JWT_SECRET) as { sub: string; email: string; role: string };" : "",
    usesJwt ? "}" : "",
    usesJwt ? "" : "",
    "export async function validateSessionByToken(token: string) {",
    usesSession
      ? options.sessionStorage === "redis"
        ? "  return getSessionFromRedis(token);"
        : "  return getSessionByToken(token);"
      : "  return null;",
    "}",
    "",
    "export async function forgotPassword(email: string) {",
    "  const user = await getUserByEmail(email);",
    '  if (!user) return { message: "If account exists, reset instructions were created" };',
    "  const token = uuidv4();",
    "  const expiresAt = new Date(Date.now() + env.RESET_TOKEN_EXPIRES_MINUTES * 60 * 1000);",
    "  await saveResetTokenWithExpiry(email, token, expiresAt);",
    options.includeNodemailer
      ? '  await sendMail(email, "Reset password", `Reset token: ${token}`);'
      : "  // No e-mail provider selected. Token is kept in memory for demo usage.",
    options.includeAuditLog
      ? "  await logAuditEvent({ event: 'password_reset', email: user.email, metadata: { phase: 'request' } });"
      : "",
    '  return { message: "Reset flow initiated", expiresAt: expiresAt.toISOString() };',
    "}",
    "",
    "export async function resetPassword(token: string, newPassword: string) {",
    "  const email = await consumeResetToken(token);",
    '  if (!email) throw new Error("Invalid or expired reset token");',
    "  const passwordHash = await bcrypt.hash(newPassword, 10);",
    "  const updated = await updateUserPassword(email, passwordHash);",
    '  if (!updated) throw new Error("User not found");',
    options.includeAuditLog
      ? "  await logAuditEvent({ event: 'password_reset', userId: updated.id, email: updated.email, metadata: { phase: 'confirm' } });"
      : "",
    "  return { email: updated.email };",
    "}",
    "",
    isRoleMode && includes.has("change-role")
      ? "export async function changeUserRole(email: string, newRole: string) {"
      : "",
    isRoleMode && includes.has("change-role") ? "  const user = await getUserByEmail(email);" : "",
    isRoleMode && includes.has("change-role") ? "  if (!user) throw new Error('User not found');" : "",
    isRoleMode && includes.has("change-role") ? "  await assertRoleExists(newRole);" : "",
    isRoleMode && includes.has("change-role") ? "  const updated = await updateUserRole(email, newRole);" : "",
    isRoleMode && includes.has("change-role") ? "  if (!updated) throw new Error('User not found');" : "",
    isRoleMode && includes.has("change-role") && options.includeAuditLog
      ? "  await logAuditEvent({ event: 'role_change', userId: user.id, email: user.email, metadata: { newRole } });"
      : "",
    isRoleMode && includes.has("change-role") ? "  const usersCount = (await listUsers()).length;" : "",
    isRoleMode && includes.has("change-role")
      ? "  return { id: updated.id, email: updated.email, role: updated.role, usersCount };"
      : "",
    isRoleMode && includes.has("change-role") ? "}" : "",
    "",
    usesRefresh ? "export async function refreshAccessToken(refreshToken: string) {" : "",
    usesRefresh ? "  try {" : "",
    usesRefresh
      ? "    const decoded = jwt.verify(refreshToken, env.JWT_SECRET) as { sub: string; email: string };"
      : "",
    usesRefresh && usesSession ? "    const session = await validateSessionByToken(refreshToken);" : "",
    usesRefresh && usesSession
      ? "    if (!session) throw new Error('Session not found or expired - refresh token invalid');"
      : "",
    usesRefresh ? "    const user = await getUserByEmail(decoded.email);" : "",
    usesRefresh ? "    if (!user) throw new Error('User not found');" : "",
    usesRefresh
      ? `    const newAccessToken = generateToken({ sub: user.id, email: user.email, role: ${isRoleMode ? "user.role" : "'user'"} });`
      : "",
    usesRefresh ? "    return { token: newAccessToken, user: toPublicUser(user) };" : "",
    usesRefresh ? "  } catch (error) {" : "",
    usesRefresh ? "    throw new Error('Invalid or expired refresh token');" : "",
    usesRefresh ? "  }" : "",
    usesRefresh ? "}" : "",
    usesRefresh ? "" : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildMongooseRoleRepositoryTs() {
  return [
    "import mongoose from 'mongoose';",
    "",
    "const roleSchema = new mongoose.Schema(",
    "  {",
    "    name: { type: String, required: true, unique: true, index: true },",
    "    displayName: { type: String, required: true },",
    "    isActive: { type: Boolean, default: true },",
    "  },",
    "  { timestamps: true },",
    ");",
    "",
    "const RoleModel = mongoose.models.Role || mongoose.model('Role', roleSchema);",
    "",
    "export async function roleExists(name: string) {",
    "  const count = await RoleModel.countDocuments({ name });",
    "  return count > 0;",
    "}",
    "",
    "export async function seedRoles(roleNames: string[]) {",
    "  for (const name of roleNames) {",
    "    await RoleModel.updateOne(",
    "      { name },",
    "      { $setOnInsert: { name, displayName: name } },",
    "      { upsert: true },",
    "    );",
    "  }",
    "}",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildAuthControllerTs(options) {
  if (!options.includeAuth) {
    return [
      "import { Request, Response } from 'express';",
      "import { StatusCodes } from 'http-status-codes';",
      "import { createErrorResponse } from '../lib/response';",
      "",
      "function authDisabled(res: Response) {",
      "  return res.status(StatusCodes.NOT_IMPLEMENTED).json(createErrorResponse('Auth module is disabled', [], 'AUTH_DISABLED'));",
      "}",
      "",
      "export function registerController(_req: Request, res: Response) { return authDisabled(res); }",
      "export function loginController(_req: Request, res: Response) { return authDisabled(res); }",
      "export function forgotPasswordController(_req: Request, res: Response) { return authDisabled(res); }",
      "export function resetPasswordController(_req: Request, res: Response) { return authDisabled(res); }",
      "export function changeRoleController(_req: Request, res: Response) { return authDisabled(res); }",
      "export function verifyEmailController(_req: Request, res: Response) { return authDisabled(res); }",
      "export function resendVerificationController(_req: Request, res: Response) { return authDisabled(res); }",
      "export function meController(_req: Request, res: Response) { return authDisabled(res); }",
      "",
    ].join("\n");
  }

  const includes = new Set(options.authEndpoints);
  const isRoleMode = options.authMode === "role";
  const usesSession = Boolean(options.usesSession);
  const usesRefresh = Boolean(options.usesRefresh);
  const usesJwt = Boolean(options.usesJwt);
  const useCookieTransport = options.authTransport === "cookie" || options.authTransport === "dual";
  const roleDefault =
    options.authMode === "role"
      ? options.roles.includes("user")
        ? "user"
        : options.roles[options.roles.length - 1]
      : "user";

  return [
    "import { Request, Response, NextFunction } from 'express';",
    "import { StatusCodes } from 'http-status-codes';",
    `import { forgotPassword, loginUser, registerUser, resetPassword${isRoleMode && includes.has("change-role") ? ", changeUserRole" : ""}${options.includeEmailVerification ? ", resendVerification, verifyEmail" : ""}${usesRefresh ? ", refreshAccessToken" : ""} } from '../services/auth.service';`,
    `import { validateForgotPasswordInput, validateLoginInput, validateRegisterInput, validateResetPasswordInput${isRoleMode && includes.has("change-role") ? ", validateChangeRoleInput" : ""}${options.includeEmailVerification ? ", validateResendVerificationInput, validateVerifyEmailInput" : ""} } from '../lib/auth-validation';`,
    "import { createSuccessResponse, createErrorResponse } from '../lib/response';",
    options.includeBruteforce ? "import { markAuthFailure } from '../middlewares/bruteforce.middleware';" : "",
    "",
    includes.has("register")
      ? "export async function registerController(req: Request, res: Response, next: NextFunction) {"
      : "",
    includes.has("register") ? "  try {" : "",
    includes.has("register")
      ? `    const { email, password, role } = validateRegisterInput(req.body, '${roleDefault}');`
      : "",
    includes.has("register") ? "    const user = await registerUser(email, password, role);" : "",
    includes.has("register")
      ? '    return res.status(StatusCodes.CREATED).json(createSuccessResponse("User registered", { user }));'
      : "",
    includes.has("register") ? "  } catch (error) {" : "",
    includes.has("register") ? "    return next(error);" : "",
    includes.has("register") ? "  }" : "",
    includes.has("register") ? "}" : "",
    includes.has("register") ? "" : "",
    includes.has("login")
      ? "export async function loginController(req: Request, res: Response, next: NextFunction) {"
      : "",
    includes.has("login") ? "  try {" : "",
    includes.has("login") ? "    const { email, password } = validateLoginInput(req.body);" : "",
    includes.has("login") ? "    const result = await loginUser(email, password);" : "",
    includes.has("login") && useCookieTransport && usesJwt
      ? "    if (result.token) res.cookie('access_token', result.token, { httpOnly: true, sameSite: 'lax' });"
      : "",
    includes.has("login") && useCookieTransport && !usesJwt
      ? "    if (result.sessionToken) res.cookie('session_token', result.sessionToken, { httpOnly: true, sameSite: 'lax' });"
      : "",
    includes.has("login") && useCookieTransport && usesRefresh
      ? "    if (result.refreshToken) res.cookie('refresh_token', result.refreshToken, { httpOnly: true, sameSite: 'lax' });"
      : "",
    includes.has("login") && usesSession ? "    req.session.userId = result.user.id;" : "",
    includes.has("login") && usesSession && isRoleMode ? "    req.session.role = result.user.role;" : "",
    includes.has("login")
      ? '    return res.status(StatusCodes.OK).json(createSuccessResponse("Login successful", result));'
      : "",
    includes.has("login") ? "  } catch (error) {" : "",
    includes.has("login") && options.includeBruteforce ? "    markAuthFailure(req);" : "",
    includes.has("login") ? "    return next(error);" : "",
    includes.has("login") ? "  }" : "",
    includes.has("login") ? "}" : "",
    includes.has("login") ? "" : "",
    includes.has("forgot-password")
      ? "export async function forgotPasswordController(req: Request, res: Response, next: NextFunction) {"
      : "",
    includes.has("forgot-password") ? "  try {" : "",
    includes.has("forgot-password") ? "    const { email } = validateForgotPasswordInput(req.body);" : "",
    includes.has("forgot-password") ? "    const result = await forgotPassword(email);" : "",
    includes.has("forgot-password")
      ? '    return res.status(StatusCodes.OK).json(createSuccessResponse("Reset instructions sent", result));'
      : "",
    includes.has("forgot-password") ? "  } catch (error) {" : "",
    includes.has("forgot-password") ? "    return next(error);" : "",
    includes.has("forgot-password") ? "  }" : "",
    includes.has("forgot-password") ? "}" : "",
    includes.has("forgot-password") ? "" : "",
    includes.has("reset-password")
      ? "export async function resetPasswordController(req: Request, res: Response, next: NextFunction) {"
      : "",
    includes.has("reset-password") ? "  try {" : "",
    includes.has("reset-password") ? "    const { token, newPassword } = validateResetPasswordInput(req.body);" : "",
    includes.has("reset-password") ? "    const result = await resetPassword(token, newPassword);" : "",
    includes.has("reset-password")
      ? '    return res.status(StatusCodes.OK).json(createSuccessResponse("Password reset successful", result));'
      : "",
    includes.has("reset-password") ? "  } catch (error) {" : "",
    includes.has("reset-password") ? "    return next(error);" : "",
    includes.has("reset-password") ? "  }" : "",
    includes.has("reset-password") ? "}" : "",
    includes.has("reset-password") ? "" : "",
    includes.has("change-role")
      ? "export async function changeRoleController(req: Request, res: Response, next: NextFunction) {"
      : "",
    includes.has("change-role") ? "  try {" : "",
    includes.has("change-role") ? "    const { email, newRole } = validateChangeRoleInput(req.body);" : "",
    includes.has("change-role") ? "    const result = await changeUserRole(email, newRole);" : "",
    includes.has("change-role")
      ? '    return res.status(StatusCodes.OK).json(createSuccessResponse("Role changed", result));'
      : "",
    includes.has("change-role") ? "  } catch (error) {" : "",
    includes.has("change-role") ? "    return next(error);" : "",
    includes.has("change-role") ? "  }" : "",
    includes.has("change-role") ? "}" : "",
    includes.has("change-role") ? "" : "",
    options.includeEmailVerification
      ? "export async function verifyEmailController(req: Request, res: Response, next: NextFunction) {"
      : "",
    options.includeEmailVerification ? "  try {" : "",
    options.includeEmailVerification ? "    const { token } = validateVerifyEmailInput(req.body);" : "",
    options.includeEmailVerification ? "    const result = await verifyEmail(token);" : "",
    options.includeEmailVerification
      ? '    return res.status(StatusCodes.OK).json(createSuccessResponse("Email verified", result));'
      : "",
    options.includeEmailVerification ? "  } catch (error) {" : "",
    options.includeEmailVerification ? "    return next(error);" : "",
    options.includeEmailVerification ? "  }" : "",
    options.includeEmailVerification ? "}" : "",
    options.includeEmailVerification ? "" : "",
    options.includeEmailVerification
      ? "export async function resendVerificationController(req: Request, res: Response, next: NextFunction) {"
      : "",
    options.includeEmailVerification ? "  try {" : "",
    options.includeEmailVerification ? "    const { email } = validateResendVerificationInput(req.body);" : "",
    options.includeEmailVerification ? "    const result = await resendVerification(email);" : "",
    options.includeEmailVerification
      ? '    return res.status(StatusCodes.OK).json(createSuccessResponse("Verification sent", result));'
      : "",
    options.includeEmailVerification ? "  } catch (error) {" : "",
    options.includeEmailVerification ? "    return next(error);" : "",
    options.includeEmailVerification ? "  }" : "",
    options.includeEmailVerification ? "}" : "",
    options.includeEmailVerification ? "" : "",
    includes.has("me") ? "export function meController(req: Request, res: Response) {" : "",
    includes.has("me")
      ? "  return res.status(StatusCodes.OK).json(createSuccessResponse('Current user', { user: req.user, session: { userId: req.session.userId, role: req.session.role } }));"
      : "",
    includes.has("me") ? "}" : "",
    includes.has("me") ? "" : "",
    usesRefresh
      ? "export async function refreshTokenController(req: Request, res: Response, next: NextFunction) {"
      : "",
    usesRefresh ? "  try {" : "",
    usesRefresh ? "    const { refreshToken } = req.body;" : "",
    usesRefresh ? "    if (!refreshToken) {" : "",
    usesRefresh
      ? "      return res.status(StatusCodes.BAD_REQUEST).json(createErrorResponse('Refresh token is required'));"
      : "",
    usesRefresh ? "    }" : "",
    usesRefresh ? "    const result = await refreshAccessToken(refreshToken);" : "",
    usesRefresh ? "    return res.status(StatusCodes.OK).json(createSuccessResponse('Token refreshed', result));" : "",
    usesRefresh ? "  } catch (error) {" : "",
    usesRefresh ? "    return next(error);" : "",
    usesRefresh ? "  }" : "",
    usesRefresh ? "}" : "",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildAuthMiddlewareTs(options) {
  if (!options.includeAuth) {
    return [
      "import { Request, Response, NextFunction } from 'express';",
      "import { StatusCodes } from 'http-status-codes';",
      "import { createErrorResponse } from '../lib/response';",
      "",
      "export function authMiddleware(_req: Request, res: Response, _next: NextFunction) {",
      "  return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse('Auth module is disabled', [], 'AUTH_DISABLED'));",
      "}",
      "",
      "export function roleMiddleware(_roles?: string[]) {",
      "  return (_req: Request, res: Response, _next: NextFunction) =>",
      "    res.status(StatusCodes.FORBIDDEN).json(createErrorResponse('Auth module is disabled', [], 'AUTH_DISABLED'));",
      "}",
      "",
    ].join("\n");
  }

  const usesJwt = Boolean(options.usesJwt);
  const usesSession = Boolean(options.usesSession);
  const isRoleMode = options.authMode === "role";

  const lines = [
    "import { Request, Response, NextFunction } from 'express';",
    "import { StatusCodes } from 'http-status-codes';",
    usesJwt && usesSession
      ? "import { validateSessionByToken, verifyToken } from '../services/auth.service';"
      : usesJwt
        ? "import { verifyToken } from '../services/auth.service';"
        : "import { validateSessionByToken } from '../services/auth.service';",
    "import { createErrorResponse } from '../lib/response';",
    "",
    "function readCookie(req: Request, name: string) {",
    "  const raw = String(req.headers.cookie ?? '');",
    "  const pairs = raw.split(';').map((p) => p.trim());",
    "  const found = pairs.find((p) => p.startsWith(`${name}=`));",
    "  return found ? decodeURIComponent(found.split('=')[1] ?? '') : '';",
    "}",
    "",
    "export async function authMiddleware(req: Request, res: Response, next: NextFunction) {",
  ];

  if (options.authTransport === "cookie") {
    lines.push(
      "  const sessionHeader = String(req.headers['x-session-token'] ?? '');",
      "  const token = sessionHeader || readCookie(req, 'access_token') || readCookie(req, 'session_token');",
    );
  } else if (options.authTransport === "dual") {
    lines.push(
      "  const authHeader = req.headers.authorization ?? '';",
      "  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';",
      "  const sessionHeader = String(req.headers['x-session-token'] ?? '');",
      "  const cookieToken = readCookie(req, 'access_token') || readCookie(req, 'session_token');",
      "  const tokenCandidates = [bearer, sessionHeader, cookieToken].filter(Boolean);",
    );
  } else {
    lines.push(
      "  const authHeader = req.headers.authorization ?? '';",
      "  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';",
      "  const sessionHeader = String(req.headers['x-session-token'] ?? '');",
      "  const finalToken = token || sessionHeader;",
    );
    lines.push(
      '  if (!finalToken) return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Missing auth token"));',
    );
    if (usesJwt) {
      if (usesSession) {
        lines.push(
          "  try {",
          "    const payload = verifyToken(finalToken);",
          "    const session = await validateSessionByToken(finalToken);",
          '    if (!session) return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Session not found"));',
          "    req.user = payload;",
          "    return next();",
          "  } catch (_error) {",
          '    return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Invalid token"));',
          "  }",
        );
      } else {
        lines.push(
          "  try {",
          "    req.user = verifyToken(finalToken);",
          "    return next();",
          "  } catch (_error) {",
          '    return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Invalid token"));',
          "  }",
        );
      }
    } else {
      lines.push(
        "  const session = await validateSessionByToken(finalToken);",
        '  if (!session) return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Session not found"));',
        isRoleMode
          ? "  req.user = { sub: session.userId, email: '', role: String(req.session?.role ?? 'user') };"
          : "  req.user = { sub: session.userId, email: '' };",
        "  return next();",
      );
    }
    lines.push("}", "");
  }

  if (options.authTransport === "dual") {
    lines.push(
      '  if (tokenCandidates.length === 0) return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Missing auth token"));',
    );
    if (usesJwt) {
      if (usesSession) {
        lines.push(
          "  for (const candidate of tokenCandidates) {",
          "    try {",
          "      const payload = verifyToken(candidate);",
          "      const session = await validateSessionByToken(candidate);",
          "      if (!session) continue;",
          "      req.user = payload;",
          "      return next();",
          "    } catch (_error) {",
          "      continue;",
          "    }",
          "  }",
          '  return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Invalid token"));',
          "}",
          "",
        );
      } else {
        lines.push(
          "  for (const candidate of tokenCandidates) {",
          "    try {",
          "      req.user = verifyToken(candidate);",
          "      return next();",
          "    } catch (_error) {",
          "      continue;",
          "    }",
          "  }",
          '  return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Invalid token"));',
          "}",
          "",
        );
      }
    } else {
      lines.push(
        "  for (const candidate of tokenCandidates) {",
        "    const session = await validateSessionByToken(candidate);",
        "    if (!session) continue;",
        isRoleMode
          ? "    req.user = { sub: session.userId, email: '', role: String(req.session?.role ?? 'user') };"
          : "    req.user = { sub: session.userId, email: '' };",
        "    return next();",
        "  }",
        '  return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Session not found"));',
        "}",
        "",
      );
    }
  }

  if (options.authTransport === "cookie") {
    lines.push(
      '  if (!token) return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Missing auth token"));',
    );
    if (usesJwt) {
      if (usesSession) {
        lines.push(
          "  try {",
          "    const payload = verifyToken(token);",
          "    const session = await validateSessionByToken(token);",
          '    if (!session) return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Session not found"));',
          "    req.user = payload;",
          "    return next();",
          "  } catch (_error) {",
          '    return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Invalid token"));',
          "  }",
        );
      } else {
        lines.push(
          "  try {",
          "    req.user = verifyToken(token);",
          "    return next();",
          "  } catch (_error) {",
          '    return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Invalid token"));',
          "  }",
        );
      }
    } else {
      lines.push(
        "  const session = await validateSessionByToken(token);",
        '  if (!session) return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse("Session not found"));',
        isRoleMode
          ? "  req.user = { sub: session.userId, email: '', role: String(req.session?.role ?? 'user') };"
          : "  req.user = { sub: session.userId, email: '' };",
        "  return next();",
      );
    }
    lines.push("}", "");
  }

  if (isRoleMode) {
    lines.push(
      "export function roleMiddleware(roles?: string[]) {",
      "  return (req: Request, res: Response, next: NextFunction) => {",
      '    const role = String(req.user?.role ?? "");',
      "    if (!role) {",
      '      return res.status(StatusCodes.FORBIDDEN).json(createErrorResponse("Forbidden"));',
      "    }",
      "    if (roles && roles.length > 0 && !roles.includes(role)) {",
      '      return res.status(StatusCodes.FORBIDDEN).json(createErrorResponse("Forbidden"));',
      "    }",
      "    return next();",
      "  };",
      "}",
      "",
    );
  } else {
    lines.push(
      "export function roleMiddleware(_roles?: string[]) {",
      "  return (_req: Request, _res: Response, next: NextFunction) => next();",
      "}",
      "",
    );
  }

  return lines.join("\n");
}

function buildAuthRoutesTs(options) {
  if (!options.includeAuth) {
    return ["import { Router } from 'express';", "", "export const authRouter = Router();", ""].join("\n");
  }

  const includes = new Set(options.authEndpoints);
  const controllerImports = [];

  if (includes.has("forgot-password")) controllerImports.push("forgotPasswordController");
  if (includes.has("login")) controllerImports.push("loginController");
  if (includes.has("me")) controllerImports.push("meController");
  if (includes.has("reset-password")) controllerImports.push("resetPasswordController");
  if (includes.has("change-role")) controllerImports.push("changeRoleController");
  if (includes.has("register")) controllerImports.push("registerController");
  if (options.includeEmailVerification) controllerImports.push("verifyEmailController", "resendVerificationController");
  if (options.usesRefresh) controllerImports.push("refreshTokenController");

  const lines = [
    "import { Router } from 'express';",
    options.authMode === "role"
      ? "import { authMiddleware, roleMiddleware } from '../middlewares/auth.middleware';"
      : "import { authMiddleware } from '../middlewares/auth.middleware';",
    options.includePermissionMiddleware
      ? "import { requirePermission } from '../middlewares/permission.middleware';"
      : "",
    options.includeBruteforce ? "import { bruteforceGuard } from '../middlewares/bruteforce.middleware';" : "",
    `import { ${controllerImports.join(", ")} } from '../controllers/auth.controller';`,
    "",
    "export const authRouter = Router();",
  ];

  if (includes.has("register")) {
    lines.push("authRouter.post('/register', registerController);");
  }

  if (includes.has("login")) {
    lines.push(
      options.includeBruteforce
        ? "authRouter.post('/login', bruteforceGuard, loginController);"
        : "authRouter.post('/login', loginController);",
    );
  }

  if (includes.has("forgot-password")) {
    lines.push("authRouter.post('/forgot-password', forgotPasswordController);");
  }

  if (includes.has("reset-password")) {
    lines.push(
      options.includeBruteforce
        ? "authRouter.post('/reset-password', bruteforceGuard, resetPasswordController);"
        : "authRouter.post('/reset-password', resetPasswordController);",
    );
  }

  if (options.includeEmailVerification) {
    lines.push("authRouter.post('/verify-email', verifyEmailController);");
    lines.push("authRouter.post('/resend-verification', resendVerificationController);");
  }

  if (includes.has("change-role")) {
    lines.push(
      options.includePermissionMiddleware
        ? "authRouter.post('/change-role', authMiddleware, requirePermission('canRoleUpdate'), changeRoleController);"
        : "authRouter.post('/change-role', authMiddleware, changeRoleController);",
    );
  }

  if (includes.has("me")) {
    if (options.authMode === "role") {
      lines.push("authRouter.get('/me', authMiddleware, roleMiddleware(), meController);");
    } else {
      lines.push("authRouter.get('/me', authMiddleware, meController);");
    }
  }

  if (options.usesRefresh) {
    lines.push("authRouter.post('/refresh', refreshTokenController);");
  }
  lines.push("");
  return lines.join("\n");
}

function buildErrorMiddlewareTs(options) {
  return [
    "import { NextFunction, Request, Response } from 'express';",
    "import { StatusCodes } from 'http-status-codes';",
    "import { ZodError } from 'zod';",
    "import { createErrorResponse } from '../lib/response';",
    options.includeI18nErrors ? "import { t } from '../i18n';" : "",
    "",
    "export function notFoundHandler(req: Request, res: Response) {",
    options.includeI18nErrors
      ? "  return res.status(StatusCodes.NOT_FOUND).json(createErrorResponse(t(req.lang, 'NOT_FOUND', 'Route not found'), [], 'NOT_FOUND'));"
      : "  return res.status(StatusCodes.NOT_FOUND).json(createErrorResponse('Route not found', [], 'NOT_FOUND'));",
    "}",
    "",
    "export function errorHandler(error: Error, req: Request, res: Response, _next: NextFunction) {",
    '  console.error("Unhandled error:", error);',
    "  if (error instanceof ZodError) {",
    "    const errors = error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`.trim());",
    options.includeI18nErrors
      ? "    return res.status(StatusCodes.BAD_REQUEST).json(createErrorResponse(t(req.lang, 'VALIDATION_ERROR', 'Validation failed'), errors, 'VALIDATION_ERROR'));"
      : "    return res.status(StatusCodes.BAD_REQUEST).json(createErrorResponse('Validation failed', errors, 'VALIDATION_ERROR'));",
    "  }",
    "  const isProd = process.env.NODE_ENV === 'production';",
    "  const safeMessage = isProd ? 'Internal server error' : error.message || 'Internal server error';",
    options.includeI18nErrors
      ? "  return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json(createErrorResponse(t(req.lang, 'INTERNAL_ERROR', safeMessage), [], 'INTERNAL_ERROR'));"
      : "  return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json(createErrorResponse(safeMessage, [], 'INTERNAL_ERROR'));",
    "}",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildExpressTypesTs() {
  return [
    "import 'express';",
    "",
    "declare global {",
    "  namespace Express {",
    "    interface Request {",
    "      user?: { sub: string; email: string; role?: string };",
    "      lang?: 'tr' | 'en';",
    "    }",
    "  }",
    "}",
    "",
    "export {};",
    "",
  ].join("\n");
}

function buildSessionTypesTs() {
  return [
    "import 'express-session';",
    "",
    "declare module 'express-session' {",
    "  interface SessionData {",
    "    userId?: string;",
    "    role?: string;",
    "  }",
    "}",
    "",
    "export {};",
    "",
  ].join("\n");
}

function buildResponseLibTs() {
  return [
    "export interface ApiResponse<T = unknown> {",
    "  success: boolean;",
    "  message: string;",
    "  data?: T;",
    "  errors?: string[];",
    "  code?: string;",
    "}",
    "",
    "export const createSuccessResponse = <T>(message: string, data?: T): ApiResponse<T> => ({",
    "  success: true,",
    "  message,",
    '  ...(typeof data !== "undefined" && { data }),',
    "});",
    "",
    "export const createErrorResponse = (message: string, errors?: string[], code?: string): ApiResponse => ({",
    "  success: false,",
    "  message,",
    "  ...(errors && errors.length > 0 && { errors }),",
    "  ...(code && { code }),",
    "});",
    "",
  ].join("\n");
}

function buildValidationLibTs() {
  return [
    "import { z } from 'zod';",
    "",
    "export function parseBody<T extends z.ZodTypeAny>(schema: T, payload: unknown): z.infer<T> {",
    "  const result = schema.safeParse(payload);",
    "  if (!result.success) {",
    "    throw result.error;",
    "  }",
    "  return result.data;",
    "}",
    "",
  ].join("\n");
}

function buildStringValidationLibTs() {
  return [
    "const emailRegex = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;",
    "const roleRegex = /^[a-zA-Z0-9_-]+$/;",
    "const passwordPolicy = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).+$/;",
    "",
    "export function normalizeEmail(value: string): string {",
    "  return value.trim().toLowerCase();",
    "}",
    "",
    "export function isValidEmail(value: string): boolean {",
    "  return value.length > 0 && value.length <= 254 && emailRegex.test(value);",
    "}",
    "",
    "export function isStrongPassword(value: string): boolean {",
    "  return value.length >= 8 && value.length <= 72 && passwordPolicy.test(value);",
    "}",
    "",
    "export function isValidResetToken(value: string): boolean {",
    "  const token = value.trim();",
    "  return token.length >= 20 && token.length <= 512;",
    "}",
    "",
    "export function isValidRoleName(value: string): boolean {",
    "  const role = value.trim();",
    "  return role.length >= 2 && role.length <= 64 && roleRegex.test(role);",
    "}",
    "",
  ].join("\n");
}

function buildAuthValidationLibTs(options) {
  const isRoleMode = options.authMode === "role";
  if (!options.includeAuth) {
    return [
      "import { normalizeEmail } from './string-validation';",
      "",
      "export function validateRegisterInput(payload: unknown, defaultRole: string) {",
      "  const body = (payload ?? {}) as { email?: string; password?: string; role?: string };",
      "  return { email: normalizeEmail(String(body.email ?? '')), password: String(body.password ?? ''), role: String(body.role ?? defaultRole) };",
      "}",
      "",
      "export function validateLoginInput(payload: unknown) {",
      "  const body = (payload ?? {}) as { email?: string; password?: string };",
      "  return { email: normalizeEmail(String(body.email ?? '')), password: String(body.password ?? '') };",
      "}",
      "",
      "export function validateForgotPasswordInput(payload: unknown) {",
      "  const body = (payload ?? {}) as { email?: string };",
      "  return { email: normalizeEmail(String(body.email ?? '')) };",
      "}",
      "",
      "export function validateResetPasswordInput(payload: unknown) {",
      "  const body = (payload ?? {}) as { token?: string; newPassword?: string };",
      "  return { token: String(body.token ?? ''), newPassword: String(body.newPassword ?? '') };",
      "}",
      "",
      isRoleMode ? "export function validateChangeRoleInput(payload: unknown) {" : "",
      isRoleMode ? "  const body = (payload ?? {}) as { email?: string; newRole?: string };" : "",
      isRoleMode
        ? "  return { email: normalizeEmail(String(body.email ?? '')), newRole: String(body.newRole ?? '') };"
        : "",
      isRoleMode ? "}" : "",
      "",
      "export function validateVerifyEmailInput(payload: unknown) {",
      "  const body = (payload ?? {}) as { token?: string };",
      "  return { token: String(body.token ?? '') };",
      "}",
      "",
      "export function validateResendVerificationInput(payload: unknown) {",
      "  const body = (payload ?? {}) as { email?: string };",
      "  return { email: normalizeEmail(String(body.email ?? '')) };",
      "}",
      "",
    ].join("\n");
  }

  if (options.includeZod) {
    return [
      "import { parseBody } from './validation';",
      "import { authSchemas } from '../schemas/auth.schema';",
      "import { normalizeEmail } from './string-validation';",
      "",
      "export function validateRegisterInput(payload: unknown, defaultRole: string) {",
      "  const body = parseBody(authSchemas.register, payload);",
      isRoleMode
        ? "  return { email: normalizeEmail(body.email), password: body.password, role: body.role ?? defaultRole };"
        : "  return { email: normalizeEmail(body.email), password: body.password, role: defaultRole };",
      "}",
      "",
      "export function validateLoginInput(payload: unknown) {",
      "  const body = parseBody(authSchemas.login, payload);",
      "  return { email: normalizeEmail(body.email), password: body.password };",
      "}",
      "",
      "export function validateForgotPasswordInput(payload: unknown) {",
      "  const body = parseBody(authSchemas.forgotPassword, payload);",
      "  return { email: normalizeEmail(body.email) };",
      "}",
      "",
      "export function validateResetPasswordInput(payload: unknown) {",
      "  const body = parseBody(authSchemas.resetPassword, payload);",
      "  return { token: body.token, newPassword: body.newPassword };",
      "}",
      "",
      isRoleMode ? "export function validateChangeRoleInput(payload: unknown) {" : "",
      isRoleMode ? "  const body = parseBody(authSchemas.changeRole, payload);" : "",
      isRoleMode ? "  return { email: normalizeEmail(body.email), newRole: body.newRole };" : "",
      isRoleMode ? "}" : "",
      "",
      "export function validateVerifyEmailInput(payload: unknown) {",
      "  const body = parseBody(authSchemas.verifyEmail, payload);",
      "  return { token: body.token };",
      "}",
      "",
      "export function validateResendVerificationInput(payload: unknown) {",
      "  const body = parseBody(authSchemas.resendVerification, payload);",
      "  return { email: normalizeEmail(body.email) };",
      "}",
      "",
    ].join("\n");
  }

  return [
    isRoleMode
      ? "import { isStrongPassword, isValidEmail, isValidResetToken, isValidRoleName, normalizeEmail } from './string-validation';"
      : "import { isStrongPassword, isValidEmail, isValidResetToken, normalizeEmail } from './string-validation';",
    "",
    "function fail(message: string): never {",
    "  throw new Error(message);",
    "}",
    "",
    "function asRecord(payload: unknown): Record<string, unknown> {",
    "  if (!payload || typeof payload !== 'object') return {};",
    "  return payload as Record<string, unknown>;",
    "}",
    "",
    "function readString(payload: Record<string, unknown>, key: string): string {",
    "  const value = payload[key];",
    "  return typeof value === 'string' ? value : '';",
    "}",
    "",
    "export function validateRegisterInput(payload: unknown, defaultRole: string) {",
    "  const body = asRecord(payload);",
    "  const email = normalizeEmail(readString(body, 'email'));",
    "  const password = readString(body, 'password');",
    isRoleMode ? "  const role = readString(body, 'role').trim() || defaultRole;" : "  const role = defaultRole;",
    "",
    "  if (!email || !password) fail('email and password are required');",
    "  if (!isValidEmail(email)) fail('email is invalid');",
    "  if (!isStrongPassword(password)) fail('password is too weak');",
    isRoleMode ? "  if (!isValidRoleName(role)) fail('role is invalid');" : "",
    "",
    "  return { email, password, role };",
    "}",
    "",
    "export function validateLoginInput(payload: unknown) {",
    "  const body = asRecord(payload);",
    "  const email = normalizeEmail(readString(body, 'email'));",
    "  const password = readString(body, 'password');",
    "",
    "  if (!email || !password) fail('email and password are required');",
    "  if (!isValidEmail(email)) fail('email is invalid');",
    "  if (!isStrongPassword(password)) fail('password is too weak');",
    "",
    "  return { email, password };",
    "}",
    "",
    "export function validateForgotPasswordInput(payload: unknown) {",
    "  const body = asRecord(payload);",
    "  const email = normalizeEmail(readString(body, 'email'));",
    "",
    "  if (!email) fail('email is required');",
    "  if (!isValidEmail(email)) fail('email is invalid');",
    "",
    "  return { email };",
    "}",
    "",
    "export function validateResetPasswordInput(payload: unknown) {",
    "  const body = asRecord(payload);",
    "  const token = readString(body, 'token').trim();",
    "  const newPassword = readString(body, 'newPassword');",
    "",
    "  if (!token || !newPassword) fail('token and newPassword are required');",
    "  if (!isValidResetToken(token)) fail('token is invalid');",
    "  if (!isStrongPassword(newPassword)) fail('newPassword is too weak');",
    "",
    "  return { token, newPassword };",
    "}",
    "",
    isRoleMode ? "export function validateChangeRoleInput(payload: unknown) {" : "",
    isRoleMode ? "  const body = asRecord(payload);" : "",
    isRoleMode ? "  const email = normalizeEmail(readString(body, 'email'));" : "",
    isRoleMode ? "  const newRole = readString(body, 'newRole').trim();" : "",
    isRoleMode ? "" : "",
    isRoleMode ? "  if (!email || !newRole) fail('email and newRole are required');" : "",
    isRoleMode ? "  if (!isValidEmail(email)) fail('email is invalid');" : "",
    isRoleMode ? "  if (!isValidRoleName(newRole)) fail('newRole is invalid');" : "",
    isRoleMode ? "" : "",
    isRoleMode ? "  return { email, newRole };" : "",
    isRoleMode ? "}" : "",
    "",
    "export function validateVerifyEmailInput(payload: unknown) {",
    "  const body = asRecord(payload);",
    "  const token = readString(body, 'token').trim();",
    "  if (!token) fail('token is required');",
    "  if (!isValidResetToken(token)) fail('token is invalid');",
    "  return { token };",
    "}",
    "",
    "export function validateResendVerificationInput(payload: unknown) {",
    "  const body = asRecord(payload);",
    "  const email = normalizeEmail(readString(body, 'email'));",
    "  if (!email) fail('email is required');",
    "  if (!isValidEmail(email)) fail('email is invalid');",
    "  return { email };",
    "}",
    "",
  ].join("\n");
}

function buildValidationMiddlewareTs() {
  return [
    "import { NextFunction, Request, Response } from 'express';",
    "import { ZodError } from 'zod';",
    "import { StatusCodes } from 'http-status-codes';",
    "import { createErrorResponse } from '../lib/response';",
    "",
    "export function zodValidationErrorHandler(error: unknown, _req: Request, res: Response, next: NextFunction) {",
    "  if (!(error instanceof ZodError)) return next(error);",
    "  const errors = error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`.trim());",
    "  return res.status(StatusCodes.BAD_REQUEST).json(createErrorResponse('Validation failed', errors, 'VALIDATION_ERROR'));",
    "}",
    "",
  ].join("\n");
}

function buildAuditServiceTs(options) {
  if (options.database !== "prisma") {
    return [
      "import { env } from '../config/env';",
      "",
      "export type AuditEvent = {",
      "  event: 'login' | 'password_reset' | 'role_change';",
      "  userId?: string;",
      "  email?: string;",
      "  ip?: string;",
      "  metadata?: Record<string, unknown>;",
      "};",
      "",
      "export async function logAuditEvent(_event: AuditEvent) {",
      "  if (!env.AUDIT_LOG_ENABLED) return;",
      "  // Audit logs require Prisma database model. No in-memory fallback is used.",
      "}",
      "",
    ].join("\n");
  }

  return [
    "import { prisma } from '../config/database';",
    "import { env } from '../config/env';",
    "",
    "export type AuditEvent = {",
    "  event: 'login' | 'password_reset' | 'role_change';",
    "  userId?: string;",
    "  email?: string;",
    "  ip?: string;",
    "  metadata?: Record<string, unknown>;",
    "};",
    "",
    "export async function logAuditEvent(event: AuditEvent) {",
    "  if (!env.AUDIT_LOG_ENABLED) return;",
    "  await prisma.auditLog.create({",
    "    data: {",
    "      event: event.event,",
    "      userId: event.userId ?? null,",
    "      email: event.email ?? null,",
    "      ip: event.ip ?? null,",
    "      metadata: event.metadata ?? undefined,",
    "    },",
    "  });",
    "}",
    "",
  ].join("\n");
}

function buildBruteforceMiddlewareTs() {
  return [
    "import { Request, Response, NextFunction } from 'express';",
    "import { StatusCodes } from 'http-status-codes';",
    "import { createErrorResponse } from '../lib/response';",
    "import { env } from '../config/env';",
    "",
    "type Bucket = { count: number; resetAt: number };",
    "const buckets = new Map<string, Bucket>();",
    "",
    "function makeKey(req: Request) {",
    "  const email = String(req.body?.email ?? '').toLowerCase();",
    "  const ip = req.ip || req.socket.remoteAddress || 'unknown';",
    "  return `${ip}:${email}`;",
    "}",
    "",
    "export function bruteforceGuard(req: Request, res: Response, next: NextFunction) {",
    "  const key = makeKey(req);",
    "  const now = Date.now();",
    "  const windowMs = env.BRUTE_FORCE_WINDOW_MINUTES * 60 * 1000;",
    "  const current = buckets.get(key);",
    "  if (!current || current.resetAt < now) {",
    "    buckets.set(key, { count: 0, resetAt: now + windowMs });",
    "    return next();",
    "  }",
    "  if (current.count >= env.BRUTE_FORCE_MAX_ATTEMPTS) {",
    "    return res.status(StatusCodes.TOO_MANY_REQUESTS).json(createErrorResponse('Too many attempts', [], 'BRUTE_FORCE_BLOCKED'));",
    "  }",
    "  return next();",
    "}",
    "",
    "export function markAuthFailure(req: Request) {",
    "  const key = makeKey(req);",
    "  const now = Date.now();",
    "  const windowMs = env.BRUTE_FORCE_WINDOW_MINUTES * 60 * 1000;",
    "  const current = buckets.get(key);",
    "  if (!current || current.resetAt < now) {",
    "    buckets.set(key, { count: 1, resetAt: now + windowMs });",
    "    return;",
    "  }",
    "  current.count += 1;",
    "  buckets.set(key, current);",
    "}",
    "",
  ].join("\n");
}

function buildPermissionMiddlewareTs() {
  return [
    "import { Request, Response, NextFunction } from 'express';",
    "import { StatusCodes } from 'http-status-codes';",
    "import { prisma } from '../config/database';",
    "import { createErrorResponse } from '../lib/response';",
    "",
    "export function requirePermission(permissionKey: string) {",
    "  return async (req: Request, res: Response, next: NextFunction) => {",
    "    try {",
    "      const userId = req.user?.sub;",
    "      if (!userId) {",
    "        return res.status(StatusCodes.UNAUTHORIZED).json(createErrorResponse('Unauthorized', [], 'UNAUTHORIZED'));",
    "      }",
    "",
    "      const user = await prisma.user.findUnique({",
    "        where: { id: userId },",
    "        select: { role: { select: { permissions: true } } },",
    "      });",
    "",
    "      const permissions = user?.role?.permissions as Record<string, boolean> | null | undefined;",
    "      const allowed = Boolean(permissions?.[permissionKey]);",
    "      if (!allowed) {",
    "        return res.status(StatusCodes.FORBIDDEN).json(createErrorResponse('Permission denied', [], 'PERMISSION_DENIED'));",
    "      }",
    "      return next();",
    "    } catch (error) {",
    "      return next(error);",
    "    }",
    "  };",
    "}",
    "",
  ].join("\n");
}

function buildDocsRoutesTs() {
  return [
    "import { Router } from 'express';",
    "import swaggerUi from 'swagger-ui-express';",
    "import { openApiDocument } from '../docs/openapi';",
    "",
    "export const docsRouter = Router();",
    "docsRouter.get('/json', (_req, res) => res.status(200).json(openApiDocument));",
    "docsRouter.use('/', swaggerUi.serve, swaggerUi.setup(openApiDocument));",
    "",
  ].join("\n");
}

function buildOpenApiDocsTs(options) {
  return [
    "export const openApiDocument = {",
    "  openapi: '3.0.3',",
    "  info: {",
    "    title: 'Generated API',",
    "    version: '1.0.0',",
    "  },",
    `  servers: [{ url: 'http://localhost:${options.port}${options.apiPrefix}' }],`,
    "  paths: {",
    "    '/auth/login': { post: { summary: 'Login', responses: { '200': { description: 'Success' } } } },",
    "    '/auth/register': { post: { summary: 'Register', responses: { '201': { description: 'Created' } } } },",
    "    '/auth/forgot-password': { post: { summary: 'Forgot Password', responses: { '200': { description: 'Reset sent' } } } },",
    "    '/auth/reset-password': { post: { summary: 'Reset Password', responses: { '200': { description: 'Password reset' } } } },",
    options.includeEmailVerification
      ? "    '/auth/verify-email': { post: { summary: 'Verify Email', responses: { '200': { description: 'Verified' } } } },"
      : "",
    options.includeEmailVerification
      ? "    '/auth/resend-verification': { post: { summary: 'Resend verification', responses: { '200': { description: 'Sent' } } } },"
      : "",
    "    '/auth/me': { get: { summary: 'Current user', responses: { '200': { description: 'OK' } } } },",
    "  },",
    "} as const;",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildI18nMessagesTs() {
  return [
    "export const messages = {",
    "  en: {",
    "    NOT_FOUND: 'Route not found',",
    "    VALIDATION_ERROR: 'Validation failed',",
    "    INTERNAL_ERROR: 'Internal server error',",
    "  },",
    "  tr: {",
    "    NOT_FOUND: 'Rota bulunamadi',",
    "    VALIDATION_ERROR: 'Dogrulama basarisiz',",
    "    INTERNAL_ERROR: 'Sunucu hatasi',",
    "  },",
    "} as const;",
    "",
  ].join("\n");
}

function buildI18nTs() {
  return [
    "import { messages } from './messages';",
    "",
    "export type Lang = 'tr' | 'en';",
    "",
    "export function normalizeLang(input?: string): Lang {",
    "  if (!input) return 'en';",
    "  const lower = input.toLowerCase();",
    "  if (lower.startsWith('tr')) return 'tr';",
    "  return 'en';",
    "}",
    "",
    "export function t(lang: Lang | undefined, code: string, fallback: string): string {",
    "  const locale = lang ?? 'en';",
    "  const dict = messages[locale] as Record<string, string>;",
    "  return dict[code] ?? fallback;",
    "}",
    "",
  ].join("\n");
}

function buildI18nMiddlewareTs() {
  return [
    "import { NextFunction, Request, Response } from 'express';",
    "import { normalizeLang } from '../i18n';",
    "",
    "export function i18nMiddleware(req: Request, _res: Response, next: NextFunction) {",
    "  const header = String(req.headers['x-lang'] ?? req.headers['accept-language'] ?? 'en');",
    "  req.lang = normalizeLang(header);",
    "  next();",
    "}",
    "",
  ].join("\n");
}

function buildUsersRepositoryTs(options) {
  if (options.database === "prisma") {
    return [
      "import { prisma } from '../config/database';",
      "",
      "export type UserEntity = {",
      "  id: string;",
      "  email: string;",
      "  name: string;",
      "  deletedAt: string | null;",
      "};",
      "",
      "export function seedUsers() {",
      "  // Prisma mode intentionally has no demo seed here.",
      "}",
      "",
      "function mapUser(user: { id: string; email: string; name: string | null; isActive: boolean; updatedAt: Date }): UserEntity {",
      "  return {",
      "    id: user.id,",
      "    email: user.email,",
      "    name: user.name ?? '',",
      "    deletedAt: user.isActive ? null : user.updatedAt.toISOString(),",
      "  };",
      "}",
      "",
      "export async function listUsers(includeDeleted = false) {",
      "  const users = await prisma.user.findMany({",
      "    where: includeDeleted ? undefined : { isActive: true },",
      "    select: { id: true, email: true, name: true, isActive: true, updatedAt: true },",
      "  });",
      "  return users.map(mapUser);",
      "}",
      "",
      "export async function softDeleteUser(id: string) {",
      "  const user = await prisma.user.update({",
      "    where: { id },",
      "    data: { isActive: false },",
      "    select: { id: true, email: true, name: true, isActive: true, updatedAt: true },",
      "  }).catch(() => null);",
      "  return user ? mapUser(user) : null;",
      "}",
      "",
      "export async function restoreUser(id: string) {",
      "  const user = await prisma.user.update({",
      "    where: { id },",
      "    data: { isActive: true },",
      "    select: { id: true, email: true, name: true, isActive: true, updatedAt: true },",
      "  }).catch(() => null);",
      "  return user ? mapUser(user) : null;",
      "}",
      "",
    ].join("\n");
  }

  return [
    "import { v4 as uuidv4 } from 'uuid';",
    "",
    "export type UserEntity = {",
    "  id: string;",
    "  email: string;",
    "  name: string;",
    "  deletedAt: string | null;",
    "};",
    "",
    "const users = new Map<string, UserEntity>();",
    "",
    "export function seedUsers() {",
    "  if (users.size > 0) return;",
    "  const demo: UserEntity = { id: uuidv4(), email: 'demo@example.com', name: 'Demo User', deletedAt: null };",
    "  users.set(demo.id, demo);",
    "}",
    "",
    "export function listUsers(includeDeleted = false) {",
    "  const all = [...users.values()];",
    "  return includeDeleted ? all : all.filter((u) => !u.deletedAt);",
    "}",
    "",
    "export function softDeleteUser(id: string) {",
    "  const user = users.get(id);",
    "  if (!user) return null;",
    "  user.deletedAt = new Date().toISOString();",
    "  users.set(id, user);",
    "  return user;",
    "}",
    "",
    "export function restoreUser(id: string) {",
    "  const user = users.get(id);",
    "  if (!user) return null;",
    "  user.deletedAt = null;",
    "  users.set(id, user);",
    "  return user;",
    "}",
    "",
  ].join("\n");
}

function buildUsersServiceTs() {
  return [
    "import { listUsers, restoreUser, seedUsers, softDeleteUser } from '../repositories/user.repository';",
    "",
    "seedUsers();",
    "",
    "export async function getUsers(includeDeleted: boolean) {",
    "  return await listUsers(includeDeleted);",
    "}",
    "",
    "export async function deleteUser(id: string) {",
    "  return await softDeleteUser(id);",
    "}",
    "",
    "export async function undeleteUser(id: string) {",
    "  return await restoreUser(id);",
    "}",
    "",
  ].join("\n");
}

function buildUsersControllerTs() {
  return [
    "import { Request, Response } from 'express';",
    "import { StatusCodes } from 'http-status-codes';",
    "import { createErrorResponse, createSuccessResponse } from '../lib/response';",
    "import { deleteUser, getUsers, undeleteUser } from '../services/user.service';",
    "",
    "export async function listUsersController(req: Request, res: Response) {",
    "  const includeDeleted = String(req.query.includeDeleted ?? 'false') === 'true';",
    "  const users = await getUsers(includeDeleted);",
    "  return res.status(StatusCodes.OK).json(createSuccessResponse('Users listed', { users }));",
    "}",
    "",
    "export async function deleteUserController(req: Request, res: Response) {",
    "  const user = await deleteUser(String(req.params.id ?? ''));",
    "  if (!user) return res.status(StatusCodes.NOT_FOUND).json(createErrorResponse('User not found', [], 'NOT_FOUND'));",
    "  return res.status(StatusCodes.OK).json(createSuccessResponse('User soft deleted', { user }));",
    "}",
    "",
    "export async function restoreUserController(req: Request, res: Response) {",
    "  const user = await undeleteUser(String(req.params.id ?? ''));",
    "  if (!user) return res.status(StatusCodes.NOT_FOUND).json(createErrorResponse('User not found', [], 'NOT_FOUND'));",
    "  return res.status(StatusCodes.OK).json(createSuccessResponse('User restored', { user }));",
    "}",
    "",
  ].join("\n");
}

function buildUsersRoutesTs() {
  return [
    "import { Router } from 'express';",
    "import { authMiddleware } from '../middlewares/auth.middleware';",
    "import { deleteUserController, listUsersController, restoreUserController } from '../controllers/user.controller';",
    "",
    "export const usersRouter = Router();",
    "usersRouter.get('/', authMiddleware, listUsersController);",
    "usersRouter.delete('/:id', authMiddleware, deleteUserController);",
    "usersRouter.post('/:id/restore', authMiddleware, restoreUserController);",
    "",
  ].join("\n");
}

function buildPrismaSeedTs(options) {
  const roleNames = options.roles.map((x) => x.toUpperCase());
  const roleCreates = roleNames
    .map(
      (role, index) =>
        `  await prisma.role.upsert({ where: { name: '${role}' }, update: {}, create: { name: '${role}', displayName: '${role}', isActive: true, permissions: { canUserCreate: ${index === 0}, canUserUpdate: ${index === 0}, canRoleUpdate: ${index === 0} } } });`,
    )
    .join("\n");

  const hierarchy = roleNames
    .slice(1)
    .map(
      (child) =>
        `  await prisma.roleHierarchy.createMany({ data: [{ parentRoleId: parent.id, childRoleId: (await prisma.role.findUnique({ where: { name: '${child}' } }))!.id }], skipDuplicates: true });`,
    )
    .join("\n");

  return [
    "import { PrismaClient } from '@prisma/client';",
    "",
    "const prisma = new PrismaClient();",
    "",
    "async function main() {",
    options.includeRolePermissions ? roleCreates : "  // Role permission model disabled.",
    options.includeRolePermissions
      ? `  const parent = await prisma.role.findUniqueOrThrow({ where: { name: '${roleNames[0] || "SUPERADMIN"}' } });`
      : "",
    options.includeRolePermissions ? hierarchy : "",
    "}",
    "",
    "main()",
    "  .catch((error) => {",
    "    console.error(error);",
    "    process.exit(1);",
    "  })",
    "  .finally(async () => {",
    "    await prisma.$disconnect();",
    "  });",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildAuthSchemaTs(options) {
  const isRoleMode = options.authMode === "role";
  return [
    "import { z } from 'zod';",
    isRoleMode
      ? "import { isStrongPassword, isValidEmail, isValidResetToken, isValidRoleName, normalizeEmail } from '../lib/string-validation';"
      : "import { isStrongPassword, isValidEmail, isValidResetToken, normalizeEmail } from '../lib/string-validation';",
    "",
    "const emailValue = z.string().trim().transform((val) => normalizeEmail(val)).refine((val) => isValidEmail(val), { message: 'email is invalid' });",
    "const passwordValue = z.string().refine((val) => isStrongPassword(val), { message: 'password is too weak' });",
    "const resetTokenValue = z.string().trim().refine((val) => isValidResetToken(val), { message: 'token is invalid' });",
    isRoleMode
      ? "const roleNameValue = z.string().trim().refine((val) => isValidRoleName(val), { message: 'role is invalid' });"
      : "",
    isRoleMode ? "const roleValue = roleNameValue.optional();" : "",
    "",
    "export const authSchemas = {",
    "  login: z.object({",
    "    email: emailValue,",
    "    password: passwordValue",
    "  }).strict(),",
    "  register: z.object({",
    "    email: emailValue,",
    "    password: passwordValue,",
    isRoleMode ? "    role: roleValue" : "",
    "  }).strict(),",
    "  forgotPassword: z.object({",
    "    email: emailValue",
    "  }).strict(),",
    "  resetPassword: z.object({",
    "    token: resetTokenValue,",
    "    newPassword: passwordValue",
    "  }).strict(),",
    isRoleMode ? "  changeRole: z.object({" : "",
    isRoleMode ? "    email: emailValue," : "",
    isRoleMode ? "    newRole: roleNameValue" : "",
    isRoleMode ? "  }).strict()," : "",
    "  verifyEmail: z.object({",
    "    token: resetTokenValue",
    "  }).strict(),",
    "  resendVerification: z.object({",
    "    email: emailValue",
    "  }).strict()",
    "};",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildSessionRepositoryTs(options) {
  const lines = [
    "export type PersistedSession = {",
    "  id: string;",
    "  userId: string;",
    "  accessToken: string;",
    "  role?: string;",
    "  expiresAt: string;",
    "};",
    "",
  ];

  if (options.includeRedis) {
    lines.push("import { redisClient } from '../config/redis';");
    lines.push("");
    lines.push("export async function persistSessionToRedis(session: PersistedSession) {");
    lines.push("  const key = `session:${session.accessToken}`;");
    lines.push(
      "  await redisClient.set(key, JSON.stringify(session), { EX: Math.max(60, Math.floor((new Date(session.expiresAt).getTime() - Date.now()) / 1000)) });",
    );
    lines.push("}");
    lines.push("");
    lines.push("export async function getSessionFromRedis(accessToken: string): Promise<PersistedSession | null> {");
    lines.push("  const raw = await redisClient.get(`session:${accessToken}`);");
    lines.push("  return raw ? (JSON.parse(raw) as PersistedSession) : null;");
    lines.push("}");
  } else {
    lines.push("export async function persistSessionToRedis(_session: PersistedSession) {");
    lines.push("  return; // Redis disabled");
    lines.push("}");
    lines.push("");
    lines.push("export async function getSessionFromRedis(_accessToken: string): Promise<PersistedSession | null> {");
    lines.push("  return null;");
    lines.push("}");
  }

  lines.push("");
  return lines.join("\n");
}

function buildSessionLibTs(options) {
  const lines = ["import session from 'express-session';", "import { env } from '../config/env';"];

  if (options.includeRedis) {
    lines.push("import { redisClient } from '../config/redis';");
    lines.push("import { RedisStore } from 'connect-redis';");
  }

  lines.push(
    "",
    "const baseConfig = {",
    "  secret: env.SESSION_SECRET,",
    "  resave: false,",
    "  saveUninitialized: false,",
    "  cookie: { maxAge: 1000 * 60 * 60 * 24 }",
    "};",
    "",
  );

  if (options.includeRedis) {
    lines.push("export const sessionMiddleware = session({");
    lines.push("  ...baseConfig,");
    lines.push("  store: new RedisStore({ client: redisClient })");
    lines.push("});");
  } else {
    lines.push("export const sessionMiddleware = session(baseConfig);");
  }

  lines.push("");
  return lines.join("\n");
}

function buildDatabaseTs(options) {
  if (options.database === "mongoose") {
    const roleSeedImport =
      options.includeAuth && options.authMode === "role"
        ? "import { seedRoles } from '../repositories/role.repository';"
        : "";
    const roleSeedCall =
      options.includeAuth && options.authMode === "role"
        ? `  await seedRoles([${options.roles.map((role) => `'${role}'`).join(", ")}]);`
        : "";

    return [
      "import mongoose from 'mongoose';",
      "import { env } from './env';",
      roleSeedImport,
      "",
      "export async function connectDatabase() {",
      "  await mongoose.connect(env.MONGODB_URI);",
      roleSeedCall,
      '  console.log("MongoDB connected via Mongoose.");',
      "}",
      "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  return [
    "import { PrismaClient } from '@prisma/client';",
    "",
    "export const prisma = new PrismaClient();",
    "",
    "export async function connectDatabase() {",
    "  await prisma.$connect();",
    '  console.log("MongoDB connected via Prisma.");',
    "}",
    "",
  ].join("\n");
}

function buildPrismaSchema(options) {
  // AuthJS schema for @auth/prisma-adapter
  if (options.includeAuth && options.authProvider === "authjs") {
    return [
      "generator client {",
      '  provider = "prisma-client-js"',
      "}",
      "",
      "datasource db {",
      '  provider = "mongodb"',
      '  url      = env("MONGODB_URI")',
      "}",
      "",
      "model Account {",
      '  id                String   @id @default(auto()) @map("_id") @db.ObjectId',
      "  userId            String   @db.ObjectId",
      "  type              String",
      "  provider          String",
      "  providerAccountId String",
      "  refresh_token     String?  @db.String",
      "  access_token      String?  @db.String",
      "  expires_at        Int?",
      "  token_type        String?",
      "  scope             String?",
      "  id_token          String?  @db.String",
      "  session_state     String?",
      "",
      "  user User @relation(fields: [userId], references: [id], onDelete: Cascade)",
      "",
      "  @@unique([provider, providerAccountId])",
      "}",
      "",
      "model Session {",
      '  id           String   @id @default(auto()) @map("_id") @db.ObjectId',
      "  sessionToken String   @unique",
      "  userId       String   @db.ObjectId",
      "  expires      DateTime",
      "",
      "  user User @relation(fields: [userId], references: [id], onDelete: Cascade)",
      "}",
      "",
      "model VerificationToken {",
      '  id      String   @id @default(auto()) @map("_id") @db.ObjectId',
      "  token   String   @unique",
      "  email   String",
      "  expires DateTime",
      "",
      "  @@unique([email, token])",
      "}",
      "",
      "model User {",
      '  id            String   @id @default(auto()) @map("_id") @db.ObjectId',
      "  name          String?",
      "  email         String?  @unique",
      "  emailVerified DateTime?",
      "  password      String?",
      "  image         String?",
      "  isActive      Boolean  @default(true)",
      "  role          String   @default('user')",
      "  createdAt     DateTime @default(now())",
      "  updatedAt     DateTime @updatedAt",
      "",
      "  accounts Account[]",
      "  sessions Session[]",
      "}",
    ].join("\n");
  }

  // Custom Auth schema
  const base = [
    "generator client {",
    '  provider = "prisma-client-js"',
    "}",
    "",
    "datasource db {",
    '  provider = "mongodb"',
    '  url      = env("MONGODB_URI")',
    "}",
    "",
    "model Session {",
    '  id          String   @id @default(auto()) @map("_id") @db.ObjectId',
    "  userId      String   @db.ObjectId",
    "  accessToken String   @unique",
    "  expiresAt   DateTime",
    "  createdAt   DateTime @default(now())",
    "",
    "  user User @relation(fields: [userId], references: [id])",
    "}",
    "",
    "model PasswordResetToken {",
    '  id        String   @id @default(auto()) @map("_id") @db.ObjectId',
    "  token     String   @unique",
    "  userId     String   @db.ObjectId",
    "  expiresAt DateTime",
    "  createdAt DateTime @default(now())",
    "",
    "  user User @relation(fields: [userId], references: [id])",
    "}",
    "",
  ];

  if (options.includeAuditLog) {
    base.push(
      "model AuditLog {",
      '  id        String   @id @default(auto()) @map("_id") @db.ObjectId',
      "  event     String",
      "  email     String?",
      "  userId     String?",
      "  ip        String?",
      "  metadata  Json?",
      "  createdAt DateTime @default(now())",
      "}",
      "",
    );
  }

  if (options.includeRolePermissions) {
    base.push(
      "model Role {",
      '  id          String         @id @default(auto()) @map("_id") @db.ObjectId',
      "  name        String         @unique",
      "  displayName String",
      "  description String?",
      "  permissions RolePermission",
      "  isActive    Boolean        @default(true)",
      "  createdAt   DateTime       @default(now())",
      "  updatedAt   DateTime       @updatedAt",
      "",
      '  canCreateRoles   RoleHierarchy[] @relation("ParentRole")',
      '  creatableByRoles RoleHierarchy[] @relation("ChildRole")',
      "",
      "  users User[]",
      "}",
      "",
      "model RoleHierarchy {",
      '  id           String @id @default(auto()) @map("_id") @db.ObjectId',
      "  parentRoleId String @db.ObjectId",
      "  childRoleId  String @db.ObjectId",
      "",
      '  parentRole Role @relation("ParentRole", fields: [parentRoleId], references: [id])',
      '  childRole  Role @relation("ChildRole", fields: [childRoleId], references: [id])',
      "}",
      "",
      "model User {",
      '  id           String  @id @default(auto()) @map("_id") @db.ObjectId',
      "  email        String  @unique",
      "  name         String?",
      "  lastName     String?",
      "  passwordHash String",
      "  isActive     Boolean @default(true)",
      "",
      "  role   Role   @relation(fields: [roleId], references: [id])",
      "  roleId String @db.ObjectId",
      "",
      "  emailVerified DateTime?",
      "  image         String?",
      "  createdAt     DateTime  @default(now())",
      "  updatedAt     DateTime  @updatedAt",
      "  lastLogin     DateTime?",
      "",
      "  resetTokens PasswordResetToken[]",
      "  sessions    Session[]",
      "}",
      "",
      "type RolePermission {",
      "  canUserCreate Boolean @default(false)",
      "  canUserUpdate Boolean @default(false)",
      "  canUserDelete Boolean @default(false)",
      "  canUserView   Boolean @default(false)",
      "  canUserList   Boolean @default(false)",
      "",
      "  canWorkspaceCreate       Boolean @default(false)",
      "  canWorkspaceUpdate       Boolean @default(false)",
      "  canWorkspaceDelete       Boolean @default(false)",
      "  canWorkspaceViewAll      Boolean @default(false)",
      "  canWorkspaceMemberAdd    Boolean @default(false)",
      "  canWorkspaceMemberRemove Boolean @default(false)",
      "",
      "  canRoleCreate  Boolean @default(false)",
      "  canRoleUpdate  Boolean @default(false)",
      "  canRoleDelete  Boolean @default(false)",
      "  canRoleViewAll Boolean @default(false)",
      "}",
      "",
      "model PermissionMeta {",
      '  id          String  @id @default(auto()) @map("_id") @db.ObjectId',
      "  key         String  @unique",
      "  displayName String",
      "  description String?",
      "}",
    );
  } else {
    base.push(
      "model User {",
      '  id           String   @id @default(auto()) @map("_id") @db.ObjectId',
      "  email        String   @unique",
      "  passwordHash String",
      options.authMode === "role" ? "  role         String" : "",
      "  emailVerified DateTime?",
      "  createdAt    DateTime @default(now())",
      "",
      "  sessions    Session[]",
      "  resetTokens PasswordResetToken[]",
      "}",
    );
  }

  return base.join("\n") + "\n";
}

function buildPrismaConfigTs() {
  return [
    "import { defineConfig } from 'prisma/config';",
    "",
    "export default defineConfig({",
    "  schema: './schema.prisma'",
    "});",
    "",
  ].join("\n");
}

function buildSocketTs() {
  return [
    "import type { Server as HttpServer } from 'node:http';",
    "import { Server } from 'socket.io';",
    "",
    "export function initSocket(server: HttpServer) {",
    '  const io = new Server(server, { cors: { origin: "*" } });',
    '  io.on("connection", (socket) => {',
    '    console.log("Socket connected:", socket.id);',
    '    socket.emit("welcome", { message: "Socket.IO is ready" });',
    "  });",
    "}",
    "",
  ].join("\n");
}

function buildMqttTs() {
  return [
    "import mqtt from 'mqtt';",
    "import { env } from '../config/env';",
    "",
    "let client: mqtt.MqttClient | null = null;",
    "",
    "export function connectMqtt() {",
    "  if (client) return client;",
    "  client = mqtt.connect(env.MQTT_BROKER_URL);",
    '  client.on("connect", () => console.log("MQTT connected"));',
    '  client.on("error", (error) => console.error("MQTT error:", error.message));',
    "  return client;",
    "}",
    "",
    "export function isMqttConnected() {",
    "  return Boolean(client?.connected);",
    "}",
    "",
  ].join("\n");
}

function buildRedisTs() {
  return [
    "import { createClient } from 'redis';",
    "import { env } from './env';",
    "",
    "export const redisClient = createClient({ url: env.REDIS_URL });",
    "",
    'redisClient.on("error", (error) => {',
    '  console.error("Redis error:", error);',
    "});",
    "",
    "redisClient.connect().catch((error) => {",
    '  console.error("Redis connect failed:", error);',
    "});",
    "",
  ].join("\n");
}

function buildMailerTs() {
  return [
    "import nodemailer from 'nodemailer';",
    "import { env } from '../config/env';",
    "",
    "const transporter = nodemailer.createTransport({",
    "  host: env.SMTP_HOST,",
    "  port: env.SMTP_PORT,",
    "  secure: env.SMTP_SECURE,",
    "  auth: {",
    "    user: env.SMTP_USER,",
    "    pass: env.SMTP_PASS",
    "  }",
    "});",
    "",
    "export type SendMailInput = {",
    "  to: string;",
    "  subject: string;",
    "  text?: string;",
    "  html?: string;",
    "  replyTo?: string;",
    "};",
    "",
    "export type StandardEmailTemplateInput = {",
    "  title: string;",
    "  greeting?: string;",
    "  message: string;",
    "  actionLabel?: string;",
    "  actionUrl?: string;",
    "  footerText?: string;",
    "};",
    "",
    "// Basic HTML e-mail template. Customize freely for your brand/style.",
    "export function buildStandardEmailHtml(input: StandardEmailTemplateInput) {",
    "  const greeting = input.greeting ?? 'Hello,';",
    "  const footerText = input.footerText ?? 'If you did not request this, you can safely ignore this e-mail.';",
    "  const actionSection =",
    "    input.actionLabel && input.actionUrl",
    '      ? `<p style="margin:24px 0;"><a href="${input.actionUrl}" style="display:inline-block;padding:12px 18px;background:#1f2937;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">${input.actionLabel}</a></p>`',
    "      : '';",
    "",
    "  return `",
    "<!doctype html>",
    '<html lang="en">',
    "  <head>",
    '    <meta charset="utf-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
    "    <title>${input.title}</title>",
    "  </head>",
    '  <body style="margin:0;padding:0;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#111827;">',
    '    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 0;">',
    "      <tr>",
    '        <td align="center">',
    '          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">',
    "            <tr>",
    '              <td style="padding:24px;border-bottom:1px solid #f1f5f9;">',
    '                <h1 style="margin:0;font-size:22px;line-height:1.3;">${input.title}</h1>',
    "              </td>",
    "            </tr>",
    "            <tr>",
    '              <td style="padding:24px;">',
    '                <p style="margin:0 0 12px;">${greeting}</p>',
    '                <p style="margin:0 0 12px;line-height:1.6;white-space:pre-line;">${input.message}</p>',
    "                ${actionSection}",
    '                <p style="margin:20px 0 0;color:#6b7280;font-size:13px;line-height:1.5;">${footerText}</p>',
    "              </td>",
    "            </tr>",
    "          </table>",
    "        </td>",
    "      </tr>",
    "    </table>",
    "  </body>",
    "</html>`;",
    "}",
    "",
    "export async function sendMail(inputOrTo: SendMailInput | string, subject?: string, text?: string) {",
    "  const payload =",
    "    typeof inputOrTo === 'string'",
    "      ? { to: inputOrTo, subject: subject ?? '', text: text ?? '' }",
    "      : inputOrTo;",
    "",
    "  await transporter.sendMail({",
    "    from: env.SMTP_FROM,",
    "    to: payload.to,",
    "    subject: payload.subject,",
    "    text: payload.text,",
    "    html: payload.html,",
    "    replyTo: payload.replyTo ?? env.SMTP_REPLY_TO",
    "  });",
    "}",
    "",
    "export async function sendTemplatedMail(to: string, template: StandardEmailTemplateInput, replyTo?: string) {",
    "  const html = buildStandardEmailHtml(template);",
    "  await sendMail({",
    "    to,",
    "    subject: template.title,",
    "    text: template.message,",
    "    html,",
    "    replyTo",
    "  });",
    "}",
    "",
  ].join("\n");
}

function buildDockerfile() {
  return [
    "FROM node:22-alpine",
    "WORKDIR /app",
    "COPY package*.json ./",
    "RUN npm install",
    "COPY . .",
    "RUN npm run build",
    "EXPOSE 3000",
    'CMD ["npm", "start"]',
    "",
  ].join("\n");
}

function buildDockerCompose(options) {
  const services = [
    'version: "3.9"',
    "services:",
    "  api:",
    "    build: .",
    "    ports:",
    `      - "${options.port}:${options.port}"`,
    "    env_file:",
    "      - .env",
  ];

  const dependencies = [];
  if (options.includeRedis) dependencies.push("redis");
  if (options.database === "mongoose" || options.database === "prisma") dependencies.push("mongodb");

  if (dependencies.length > 0) {
    services.push("    depends_on:");
    for (const dep of dependencies) {
      services.push(`      - ${dep}`);
    }
  }

  if (options.includeRedis) {
    services.push("", "  redis:", "    image: redis:7-alpine", "    ports:", '      - "6379:6379"');
  }

  if (options.database === "mongoose" || options.database === "prisma") {
    services.push("", "  mongodb:", "    image: mongo:8", "    ports:", '      - "27017:27017"');
  }

  return services.join("\n") + "\n";
}

function buildGithubDeployWorkflow(options) {
  const deployScript = options.includeDocker
    ? [
        '            cd "${{ secrets.VPS_TARGET_DIR }}"',
        "            docker compose down",
        "            docker compose up -d --build",
      ]
    : [
        '            cd "${{ secrets.VPS_TARGET_DIR }}"',
        "            npm ci",
        "            npm run build",
        '            pm2 restart "${{ needs.package-check.outputs.package_name }}" ; pm2 start dist/server.js --name "${{ needs.package-check.outputs.package_name }}"',
        "            pm2 save",
      ];

  return [
    "name: Deploy VPS on Version Bump",
    "",
    "on:",
    "  push:",
    '    branches: ["main"]',
    "    paths:",
    '      - "package.json"',
    '      - ".github/workflows/deploy-vps.yml"',
    ...(options.includeDocker ? ['      - "Dockerfile"', '      - "docker-compose.yml"'] : []),
    "  workflow_dispatch:",
    "",
    "jobs:",
    "  package-check:",
    "    runs-on: ubuntu-latest",
    "    outputs:",
    "      should_deploy: ${{ steps.check.outputs.should_deploy }}",
    "      package_name: ${{ steps.check.outputs.package_name }}",
    "      package_version: ${{ steps.check.outputs.package_version }}",
    "    steps:",
    "      - uses: actions/checkout@v4",
    "        with:",
    "          fetch-depth: 2",
    "      - id: check",
    "        shell: bash",
    "        run: |",
    "          CURRENT_NAME=$(node -p \"require('./package.json').name\")",
    "          CURRENT_VERSION=$(node -p \"require('./package.json').version\")",
    '          echo "package_name=$CURRENT_NAME" >> "$GITHUB_OUTPUT"',
    '          echo "package_version=$CURRENT_VERSION" >> "$GITHUB_OUTPUT"',
    "          if git rev-parse HEAD~1 >/dev/null 2>&1; then",
    "            PREV_NAME=$(git show HEAD~1:package.json | node -e \"const fs=require('fs'); const pkg=JSON.parse(fs.readFileSync(0,'utf8')); process.stdout.write(pkg.name)\")",
    "            PREV_VERSION=$(git show HEAD~1:package.json | node -e \"const fs=require('fs'); const pkg=JSON.parse(fs.readFileSync(0,'utf8')); process.stdout.write(pkg.version)\")",
    '            if [ "$CURRENT_NAME" = "$PREV_NAME" ] && [ "$CURRENT_VERSION" != "$PREV_VERSION" ]; then',
    '              echo "should_deploy=true" >> "$GITHUB_OUTPUT"',
    "            else",
    '              echo "should_deploy=false" >> "$GITHUB_OUTPUT"',
    "            fi",
    "          else",
    '            echo "should_deploy=false" >> "$GITHUB_OUTPUT"',
    "          fi",
    "",
    "  deploy:",
    "    runs-on: ubuntu-latest",
    "    needs: package-check",
    '    if: needs.package-check.outputs.should_deploy == "true"',
    "    steps:",
    "      - uses: actions/checkout@v4",
    "      - name: Upload project files",
    "        uses: appleboy/scp-action@v0.1.7",
    "        with:",
    "          host: ${{ secrets.VPS_HOST }}",
    "          username: ${{ secrets.VPS_USER }}",
    "          port: ${{ secrets.VPS_PORT }}",
    "          key: ${{ secrets.VPS_SSH_KEY }}",
    '          source: "."',
    "          target: ${{ secrets.VPS_TARGET_DIR }}",
    "      - name: Install and restart app",
    "        uses: appleboy/ssh-action@v1.2.0",
    "        with:",
    "          host: ${{ secrets.VPS_HOST }}",
    "          username: ${{ secrets.VPS_USER }}",
    "          port: ${{ secrets.VPS_PORT }}",
    "          key: ${{ secrets.VPS_SSH_KEY }}",
    "          script: |",
    ...deployScript,
    "",
    "# Required repository secrets:",
    "# VPS_HOST, VPS_USER, VPS_PORT, VPS_SSH_KEY, VPS_TARGET_DIR",
    "",
  ].join("\n");
}

// ==================== AuthJS Builders ====================

function buildAuthJsConfigTs(options) {
  return [
    "import { PrismaAdapter } from '@auth/prisma-adapter';",
    "import { AuthOptions } from '@auth/core';",
    "import CredentialsProvider from '@auth/core/providers/credentials';",
    "import { prisma } from './config/database';",
    "import bcryptjs from 'bcryptjs';",
    "",
    "export const authOptions: AuthOptions = {",
    "  adapter: PrismaAdapter(prisma),",
    "  providers: [",
    "    CredentialsProvider({",
    "      name: 'Credentials',",
    "      credentials: {",
    "        email: { label: 'Email', type: 'email', placeholder: 'user@example.com' },",
    "        password: { label: 'Password', type: 'password' },",
    "      },",
    "      async authorize(credentials) {",
    "        if (!credentials?.email || !credentials?.password) {",
    "          throw new Error('Invalid email or password');",
    "        }",
    "",
    "        const user = await prisma.user.findUnique({",
    "          where: { email: credentials.email },",
    "        });",
    "",
    "        if (!user) {",
    "          throw new Error('No user found with this email');",
    "        }",
    "",
    "        const isPasswordValid = await bcryptjs.compare(",
    "          credentials.password,",
    "          user.password || ''",
    "        );",
    "",
    "        if (!isPasswordValid) {",
    "          throw new Error('Invalid password');",
    "        }",
    "",
    "        return {",
    "          id: user.id,",
    "          email: user.email,",
    "          name: user.name,",
    "          image: user.image,",
    "        };",
    "      },",
    "    }),",
    "  ],",
    "  callbacks: {",
    "    async jwt({ token, user }) {",
    "      if (user) {",
    "        token.id = user.id;",
    "      }",
    "      return token;",
    "    },",
    "    async session({ session, token }) {",
    "      if (session.user) {",
    "        session.user.id = token.id as string;",
    "      }",
    "      return session;",
    "    },",
    "  },",
    "  pages: {",
    "    signIn: '/auth/signin',",
    "    error: '/auth/error',",
    "  },",
    "  session: {",
    "    strategy: 'jwt',",
    "    maxAge: 24 * 60 * 60,",
    "    updateAge: 60 * 60,",
    "  },",
    "  jwt: {",
    "    maxAge: 24 * 60 * 60,",
    "  },",
    "  events: {",
    "    async signIn({ user, profile }) {",
    "      console.log(`User signed in: ${user?.email}`);",
    "    },",
    "  },",
    "  debug: process.env.NODE_ENV === 'development',",
    "};",
  ].join("\n");
}

function buildAuthJsRoutesTs() {
  return [
    "import { Router, Request, Response, NextFunction } from 'express';",
    "import { handle } from '@auth/express';",
    "import { authOptions } from '../auth.config';",
    "import { StatusCodes } from 'http-status-codes';",
    "import bcryptjs from 'bcryptjs';",
    "import { prisma } from '../config/database';",
    "import { createSuccessResponse, createErrorResponse } from '../lib/response';",
    "",
    "const router = Router();",
    "",
    "// AuthJS built-in routes: /callback, /session, /signin, /signout, /csrf, /error",
    "router.use('/', handle({ auth: authOptions }));",
    "",
    "// Custom routes",
    "",
    "// POST /signup - Register new user (custom endpoint, not part of AuthJS)",
    "router.post('/signup', async (req: Request, res: Response, next: NextFunction) => {",
    "  try {",
    "    const { email, password, name } = req.body;",
    "",
    "    if (!email || !password) {",
    "      return res.status(StatusCodes.BAD_REQUEST).json(",
    "        createErrorResponse('Email and password are required', [], 'VALIDATION_ERROR')",
    "      );",
    "    }",
    "",
    "    // Check if user exists",
    "    const existingUser = await prisma.user.findUnique({",
    "      where: { email },",
    "    });",
    "",
    "    if (existingUser) {",
    "      return res.status(StatusCodes.CONFLICT).json(",
    "        createErrorResponse('User already exists', [], 'USER_EXISTS')",
    "      );",
    "    }",
    "",
    "    // Hash password and create user",
    "    const hashedPassword = await bcryptjs.hash(password, 10);",
    "    const user = await prisma.user.create({",
    "      data: {",
    "        email,",
    "        password: hashedPassword,",
    "        name: name || email.split('@')[0],",
    "      },",
    "    });",
    "",
    "    res.status(StatusCodes.CREATED).json(",
    "      createSuccessResponse({",
    "        id: user.id,",
    "        email: user.email,",
    "        name: user.name,",
    "      }, 'User created successfully')",
    "    );",
    "  } catch (error) {",
    "    next(error);",
    "  }",
    "});",
    "",
    "export default router;",
  ].join("\n");
}

main().catch((error) => {
  console.error(chalk.red("Unexpected error:"), error);
  process.exit(1);
});
