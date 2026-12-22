# Scripts

Repository scripts are TypeScript run directly by the pinned Node (`scripts/*.ts`). Each does one job, exits non-zero on failure, and never deploys or reads production data; deploys run only from CI.
