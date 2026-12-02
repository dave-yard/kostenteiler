import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
} from "react-router-dom"
import { lazy, Suspense } from "react"
import { useAuth } from "@/components/contexts/AuthContext"

const AuthenticatedLayout = lazy(() =>
  import("@/components/AuthenticatedLayout").then((module) => ({
    default: module.AuthenticatedLayout,
  }))
)
const AuthScreen = lazy(() =>
  import("@/components/AuthScreen").then((module) => ({
    default: module.AuthScreen,
  }))
)
const ExpenseListsPage = lazy(() =>
  import("./pages/ExpenseLists/ExpenseListsPage").then((module) => ({
    default: module.ExpenseListsPage,
  }))
)
const GroupOverview = lazy(() =>
  import("@/pages/GroupOverview/GroupOverview").then((module) => ({
    default: module.GroupOverview,
  }))
)
const PasswordRecovery = lazy(() =>
  import("@/pages/PasswordRecovery/PasswordRecovery").then((module) => ({
    default: module.PasswordRecovery,
  }))
)
const PersonalContacts = lazy(() =>
  import("@/pages/PersonalContacts/PersonalContacts").then((module) => ({
    default: module.PersonalContacts,
  }))
)
const ExpenseListDetailPage = lazy(() =>
  import("./pages/ExpenseListDetail/ExpenseListDetailPage").then((module) => ({
    default: module.ExpenseListDetailPage,
  }))
)
const GroupAdminPage = lazy(() =>
  import("./pages/GroupAdmin/GroupAdminPage").then((module) => ({
    default: module.GroupAdminPage,
  }))
)

function AppLoading() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-app-bg">
      <p className="text-sm text-muted-foreground" role="status">
        Ansicht wird geladen ...
      </p>
    </main>
  )
}

function PublicAuthRoute() {
  const { session } = useAuth()

  if (session) {
    return <Navigate to="/" replace />
  }

  return <AuthScreen />
}

// Router-Definition mit basename aus vite.config.ts
export const router = createBrowserRouter(
  [
    {
      path: "/auth",
      element: <PublicAuthRoute />,
    },
    {
      path: "/recovery",
      element: <PasswordRecovery />,
    },
    {
      element: <AuthenticatedLayout />,
      children: [
        {
          path: "/",
          element: <GroupOverview />,
        },
        {
          path: "/groups/:groupId/admin",
          element: <GroupAdminPage />, // analog mit useParams
        },
        {
          path: "/groups/:groupId",
          element: <ExpenseListsPage />,
        },
        {
          path: "/groups/:groupId/lists/:listId",
          element: <ExpenseListDetailPage />,
        },
        {
          path: "/contacts",
          element: <PersonalContacts />,
        },
      ],
    },
    {
      path: "*",
      element: <Navigate to="/" replace />,
    },
  ],
  {
    basename: import.meta.env.BASE_URL,
  }
)

export function App() {
  const { isLoading, isPasswordRecovery, configurationError } = useAuth()

  if (configurationError) {
    return (
      <Suspense fallback={<AppLoading />}>
        <AuthScreen />
      </Suspense>
    )
  }

  if (isPasswordRecovery) {
    return (
      <Suspense fallback={<AppLoading />}>
        <PasswordRecovery />
      </Suspense>
    )
  }

  if (isLoading) {
    return (
      <main className="flex min-h-svh items-center justify-center bg-app-bg">
        <p className="text-sm text-muted-foreground" role="status">
          Sitzung wird geladen ...
        </p>
      </main>
    )
  }

  return (
    <Suspense fallback={<AppLoading />}>
      <RouterProvider router={router} />
    </Suspense>
  )
}

export default App
