export const DEPLOY_CHART = `flowchart TD
  accTitle: Deploy pipeline
  accDescr: How a commit on main reaches production.
  push([Push to main]) --> build[Build]
  build --> tests{Tests pass?}
  tests -->|Yes| staging[Deploy to staging]
  tests -->|No| fix[Fix the failing test]
  fix --> build
  staging --> live([Live in production])`;

export const SUBGRAPH_CHART = `flowchart LR
  accTitle: Request lifecycle
  client([Browser]) --> edge[Edge cache]
  subgraph app [App server]
    edge -- miss --> api[API route]
    api --> auth{Signed in?}
  end
  auth -->|Yes| db[(Postgres)]
  auth -.->|No| login[/Sign-in page/]`;

export const ERROR_CHART = `flowchart TD
  A[Start] --o B
  B --> C[Done (finally)]
  style A fill:red`;
