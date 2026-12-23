# devops-demo: End-to-end CI/CD pipeline with Jenkins

A small Node.js/Express service (`/` and `/health` on port 3000) used to demonstrate a complete CI/CD pipeline:
**Git → Jenkins → Lint → Test → Security audit → SonarQube + Quality Gate → Versioned artifact → Nexus → Deploy DEV → Manual approval → Deploy PROD**.

All tooling runs locally in Docker (Ubuntu on WSL2 with Docker Engine) via `docker-compose`.

## Pipeline

```mermaid
flowchart LR
  dev[Developer<br/>feature branch] -->|Pull Request + merge| gh[(GitHub main)]
  gh -->|pollSCM every 2 min| J[Jenkins]
  subgraph CI
    I[Install<br/>npm ci] --> L[Lint<br/>ESLint] --> T[Unit Test<br/>Jest + JUnit + coverage]
    T --> A[Security<br/>npm audit] --> S[SonarQube<br/>analysis] --> Q{Quality Gate}
  end
  subgraph CD
    P[Package<br/>devops-demo-1.0.N.tgz] --> N[(Nexus<br/>app-artifacts)]
    N --> D[Deploy DEV :3001<br/>+ smoke test] --> M{Manual<br/>approval} --> PR[Deploy PROD :3002]
  end
  J --> I
  Q -->|pass| P
  Q -->|fail| X[Pipeline aborted]
```

| # | Stage | Tool | Fails the build when… |
|---|-------|------|-----------------------|
| 1 | Install | `npm ci` (uses lockfile) | dependencies can't be resolved |
| 2 | Lint | ESLint 9 (flat config) | any lint error |
| 3 | Unit Test | Jest + Supertest, `jest-junit` → `reports/junit.xml`, coverage → `coverage/lcov.info` | any test fails |
| 4 | Security: Dependency Audit | `npm audit --audit-level=high` (SCA) | a high/critical CVE exists |
| 5 | SonarQube Analysis | SonarScanner (SAST, code smells, coverage, duplication) | scanner error |
| 6 | Quality Gate | `waitForQualityGate abortPipeline: true` (SonarQube webhook) | gate status is FAILED |
| 7 | Package Artifact | `tar` → `devops-demo-1.0.<BUILD_NUMBER>.tgz`, archived + fingerprinted in Jenkins | |
| 8 | Publish to Nexus | `curl --upload-file` with Jenkins credential `nexus-creds` | upload rejected |
| 9 | Deploy DEV | `docker build` + `docker run` (port 3001, `APP_ENV=dev`) + `/health` smoke test | smoke test fails |
| 10 | Approve PROD | `input` step (times out after 1 h) | rejected / timeout |
| 11 | Deploy PROD | `docker run` (port 3002, `APP_ENV=prod`) + `/health` check | health check fails |

## Syllabus mapping

| Syllabus row | Topic | Where it is covered |
|---|---|---|
| A | DevOps / CI/CD basics, infra (on-prem, cloud, VMs, containers) | Whole pipeline; infra is containerised (Jenkins, SonarQube, Nexus, app) on a Linux VM (WSL2) via `docker-compose.yml` |
| B | CI/CD tools; installing & configuring one | Jenkins installed from `jenkins/Dockerfile`, configured with plugins, tools, credentials, SonarQube server; pipeline-as-code in `Jenkinsfile` |
| C.1 | Git branching, pull requests | `feature/*` branch → PR → merge to `main` on GitHub |
| C.5 | Pipeline triggered automatically by code changes | `triggers { pollSCM('H/2 * * * *') }` (webhooks can't reach a local Jenkins) |
| D.1 / D.2 | Build tools, automatically building the artifact | `npm ci` stage + **Package Artifact** stage (versioned `.tgz`) + Docker image `devops-demo:1.0.N` |
| E.1 / E.2 | Types of testing; testing in the pipeline | **Unit Test** stage (Jest unit/API tests, JUnit report, coverage); **smoke test** after each deploy |
| F.1 | Code quality: linting, SAST | **Lint** (ESLint) + **SonarQube Analysis** (SAST rules, bugs, vulnerabilities, code smells) |
| F.2 | SonarQube install & integration, quality gate & quality profile | SonarQube container backed by PostgreSQL, custom profile `devops-demo-way` (copy of built-in *Sonar way core* for JS), custom gate `devops-demo-gate` (overall coverage < 60 % fails, plus new-code conditions), **Quality Gate** stage aborts the pipeline |
| G.1 / G.2 | Artifacts & their lifecycle | Semantic version `1.0.<BUILD_NUMBER>`, archived + fingerprinted in Jenkins, build discarder keeps last 15 builds, same artifact/image promoted DEV → PROD |
| G.3 | Storing artifacts in JFrog/Nexus/Azure Artifacts | **Publish to Nexus**: raw hosted repo `app-artifacts/devops-demo/<version>/` |
| H.1 | Security in CI/CD | SCA (`npm audit`), SAST (SonarQube), quality gate, non-root app container, manual approval before PROD |
| H.2 | Storing & using credentials | Jenkins Credentials store (`nexus-creds` username/password, Sonar token as Secret text); `withCredentials` + single-quoted `sh` so secrets are never interpolated by Groovy and are masked in logs |
| I.1 | Deployment strategy & environment management | Separate DEV and PROD environments (ports, `APP_ENV`), approval gate, *recreate* strategy (see below) |

## Deployment strategy

This project uses **Recreate**: the old container is removed and the new version started (`docker rm -f` → `docker run`). It's simple and fine for a demo, but there's a short downtime.

Alternatives:

| Strategy | How it works | Pros / cons |
|---|---|---|
| **Blue-Green** | Two identical environments; deploy to the idle one (green), switch the router/load balancer, keep blue for instant rollback | Zero downtime, instant rollback; double resources |
| **Canary** | Route a small % of traffic (e.g. 5 % → 25 % → 100 %) to the new version, watch metrics, then roll forward or back | Low blast radius; needs traffic splitting + monitoring |
| **Rolling** | Replace instances a few at a time (Kubernetes default) | No extra capacity, no downtime; old and new versions run side by side during rollout |

Environment management: the **same immutable image** (`devops-demo:1.0.N`) is promoted from DEV to PROD. Only configuration (`APP_ENV`, port) differs, and PROD requires human approval.

## Security notes

- Secrets live only in the Jenkins credential store, never in Git.
- Infra secrets (the SonarQube database password) come from a local `.env` file that's git-ignored; `.env.example` documents the variable name.
- SonarQube's webhook SSRF validation is turned off only because everything runs on one local Docker network. In production you'd keep it on and allow only the CI server's address.
- `sh '...'` uses **single quotes**, so the shell (not Groovy) expands `$NU`/`$NP`. The secret never appears in the command text and Jenkins masks it in the console.
- The app image runs as the non-root `node` user and has a `HEALTHCHECK`.
- `npm ci` installs exactly what's in the lockfile (reproducible, tamper-evident).
- Lab shortcut: Jenkins runs as root with the Docker socket mounted so it can deploy containers. In production you'd use dedicated build agents instead.

## Run it locally

Prereqs: Docker Engine + Compose, ~8 GB RAM free, `vm.max_map_count >= 262144` (for SonarQube).

```bash
cp .env.example .env   # then set a strong SONAR_DB_PASSWORD
docker compose up -d --build
# Jenkins   http://localhost:8080   docker compose exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
# SonarQube http://localhost:9000   admin / admin (forces a change on first login)
# Nexus     http://localhost:8081   docker compose exec nexus cat /nexus-data/admin.password
```

One-time configuration:

1. **Jenkins**: install suggested plugins and **SonarQube Scanner**.
   - *Manage Jenkins → Tools*: SonarQube Scanner, name `SonarScanner`, install automatically.
   - *Manage Jenkins → Credentials*: `sonar-token` (Secret text) and `nexus-creds` (username/password).
   - *Manage Jenkins → System → SonarQube servers*: name `sonar`, URL `http://localhost:9000` (Jenkins uses host networking), token `sonar-token`.
   - New item → Pipeline → *Pipeline script from SCM* → Git → this repo → branch `*/main` → `Jenkinsfile`.
2. **SonarQube**: generate a token; under *Administration → General Settings → Security*, turn off local webhook validation (or allow the Jenkins address); *Administration → Configuration → Webhooks*: `http://host.docker.internal:8080/sonarqube-webhook/`; create the quality profile (http://localhost:9000/profiles) and quality gate (http://localhost:9000/quality_gates) and set them as default.
3. **Nexus**: create repository *raw (hosted)* named `app-artifacts`.

App endpoints after a successful run: DEV http://localhost:3001, PROD http://localhost:3002 (`/health` on both).

## Local development

```bash
npm install
npm run lint
npm test      # writes reports/junit.xml and coverage/lcov.info
npm start     # http://localhost:3000
```
