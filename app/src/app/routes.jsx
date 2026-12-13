import { createBrowserRouter } from 'react-router'
import Layout from './Layout'
import RouteError from './RouteError'

// Every screen is its own lazily loaded chunk, so the map and report flow
// stay small on cheap phones; dashboards and PDFs load only when opened.
const page = (load) => async () => {
  const m = await load()
  return { Component: m.default }
}

export const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { index: true, lazy: page(() => import('../features/home/HomePage')) },
      { path: 'map', lazy: page(() => import('../features/map/MapPage')) },
      { path: 'report', lazy: page(() => import('../features/report/ReportPage')) },
      { path: 'report/sent/:id', lazy: page(() => import('../features/report/SentPage')) },
      { path: 'bitten', lazy: page(() => import('../features/bitten/BittenPage')) },
      { path: 'r/:code', lazy: page(() => import('../features/receipt/ReceiptPage')) },
      { path: 'area/:id', lazy: page(() => import('../features/areas/AreaPage')) },
      { path: 'learn/marks', lazy: page(() => import('../features/learn/MarksPage')) },
      { path: 'about', lazy: page(() => import('../features/learn/AboutPage')) },

      { path: 'signin', lazy: page(() => import('../features/me/SignInPage')) },
      { path: 'me', lazy: page(() => import('../features/me/MePage')) },
      { path: 'me/settings', lazy: page(() => import('../features/me/SettingsPage')) },
      { path: 'me/areas', lazy: page(() => import('../features/community/MyAreasPage')) },
      { path: 'inbox', lazy: page(() => import('../features/notifications/InboxPage')) },

      { path: 'leaderboards', lazy: page(() => import('../features/community/LeaderboardsPage')) },
      { path: 'verify', lazy: page(() => import('../features/community/VerifyPage')) },
      { path: 'places', lazy: page(() => import('../features/places/PlacesPage')) },
      { path: 'places/new', lazy: page(() => import('../features/places/NewPlacePage')) },
      { path: 'patch', lazy: page(() => import('../features/patch/PatchPage')) },
      { path: 'animals/:id', lazy: page(() => import('../features/patch/AnimalPage')) },
      { path: 'survey', lazy: page(() => import('../features/survey/SurveyHome')) },
      { path: 'survey/learn', lazy: page(() => import('../features/survey/TrainingPage')) },
      { path: 'survey/walk', lazy: page(() => import('../features/survey/WalkPage')) },

      { path: 'org', lazy: page(() => import('../features/org/OrgHome')) },
      { path: 'org/new', lazy: page(() => import('../features/org/NewOrgPage')) },
      { path: 'org/cases/:caseId', lazy: page(() => import('../features/org/CasePage')) },
      {
        path: 'org/:orgId',
        lazy: page(() => import('../features/org/OrgLayout')),
        children: [
          { index: true, lazy: page(() => import('../features/org/CasesPage')) },
          { path: 'dashboard', lazy: page(() => import('../features/org/DashboardPage')) },
          { path: 'planner', lazy: page(() => import('../features/org/PlannerPage')) },
          { path: 'exports', lazy: page(() => import('../features/org/ExportsPage')) },
          { path: 'report', lazy: page(() => import('../features/org/DonorReportPage')) },
          { path: 'coverage', lazy: page(() => import('../features/org/CoveragePage')) },
          { path: 'team', lazy: page(() => import('../features/org/TeamPage')) },
          { path: 'log', lazy: page(() => import('../features/org/TeamLogPage')) },
          { path: 'evidence', lazy: page(() => import('../features/org/EvidencePage')) },
        ],
      },

      { path: 'progress/:orgId', lazy: page(() => import('../features/public/ProgressPage')) },
      { path: 'open-data', lazy: page(() => import('../features/public/OpenDataPage')) },
      { path: 'admin', lazy: page(() => import('../features/admin/AdminPage')) },
      { path: '*', lazy: page(() => import('./NotFound')) },
    ],
  },
])
