// All routes, registered once. Hash history (GitHub Pages subpath), so URLs look like #/database.
// Each page lives in its own file under src/pages. To build a page, replace the stub file; the route is already here.
import { createHashHistory, createRootRoute, createRoute, createRouter, useParams } from "@tanstack/react-router"
import { Shell } from "./app/shell"
import { OverviewPage } from "./pages/overview"
import { DatabasePage } from "./pages/database"
import { SubmissionsPage } from "./pages/submissions"
import { VideosPage } from "./pages/videos"
import { SamplesPage } from "./pages/samples"
import { CommissionPage } from "./pages/commission"
import { ReportsPage } from "./pages/reports"
import { GuidePage } from "./pages/guide"
import { SettingsPage } from "./pages/settings"
import { CreatorPortal } from "./pages/creator/CreatorPortal"
import { NotFound } from "./pages/not-found"
import { ClaimsPage } from "./pages/claims"
import { AgenciesPage } from "./pages/agencies"
import { AgencyPage } from "./pages/agency"

/** Search params stay loose strings. Read them in a page with useSearch({ strict: false }). */
const looseSearch = (search: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(search).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)])) as Record<string, string>

const root = createRootRoute({ component: Shell, notFoundComponent: NotFound })
const page = (path: string, component: () => React.ReactNode) => createRoute({ getParentRoute: () => root, path, component, validateSearch: looseSearch })

const routeTree = root.addChildren([
  page("/", OverviewPage),
  page("/database", DatabasePage),
  page("/submissions", SubmissionsPage),
  page("/videos", VideosPage),
  page("/samples", SamplesPage),
  page("/commission", CommissionPage),
  page("/reports", ReportsPage),
  page("/guide", GuidePage),
  page("/settings", SettingsPage),
  page("/claims", ClaimsPage),
  page("/agencies", AgenciesPage),
  createRoute({ getParentRoute: () => root, path: "/agency/$slug", validateSearch: looseSearch, component: AgencySection }),
  page("/creator", () => <CreatorPortal section="home" />),
  createRoute({ getParentRoute: () => root, path: "/creator/$section", validateSearch: looseSearch, component: CreatorSection }),
])

function CreatorSection() {
  const { section = "home" } = useParams({ strict: false }) as { section?: string }
  return <CreatorPortal section={section} />
}

function AgencySection() {
  const { slug = "" } = useParams({ strict: false }) as { slug?: string }
  return <AgencyPage key={slug} slug={slug} />
}

export const router = createRouter({ routeTree, history: createHashHistory(), scrollRestoration: false, defaultPreload: false })

declare module "@tanstack/react-router" {
  interface Register { router: typeof router }
}
