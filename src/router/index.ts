import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/auth/callback', name: 'auth-callback', component: () => import('@/views/AuthCallbackView.vue'), meta: { public: true } },
    { path: '/bienvenida', name: 'welcome', component: () => import('@/views/WelcomeView.vue'), meta: { public: true } },
    {
      path: '/',
      component: () => import('@/components/layout/AppShell.vue'),
      children: [
        { path: '', name: 'home', component: () => import('@/views/HomeView.vue') },
        { path: 'bandeja', name: 'inbox', component: () => import('@/views/InboxView.vue') },
        { path: 'planificador', name: 'planner', component: () => import('@/views/PlannerView.vue') },
        { path: 'b/:boardId', name: 'board', component: () => import('@/views/BoardView.vue'), props: true },
        { path: 'b/:boardId/c/:cardId', name: 'board-card', component: () => import('@/views/BoardView.vue'), props: true },
        // Número corto de la tarjeta en su tablero (#42)
        { path: 'b/:boardId/:number(\\d+)', name: 'board-number', component: () => import('@/views/CardNumberView.vue'), props: true },
        { path: 'c/:cardId', name: 'card', component: () => import('@/views/CardRedirectView.vue'), props: true },
        { path: 'ajustes', name: 'settings', component: () => import('@/views/SettingsView.vue') },
        { path: 'w/:workspaceId/ajustes', name: 'workspace-settings', component: () => import('@/views/WorkspaceSettingsView.vue'), props: true },
        { path: 'w/:workspaceId/tabla', name: 'workspace-table', component: () => import('@/views/WorkspaceTableView.vue'), props: true },
        { path: 'invitaciones/:token', name: 'invitation', component: () => import('@/views/InvitationView.vue'), props: true },
        { path: ':pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue') },
      ],
    },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

/** Rutas privadas: sin token se intenta la autorización silenciosa; si no hay sesión, bienvenida. */
router.beforeEach(async (to) => {
  if (to.meta.public) return true
  const auth = useAuthStore()
  if (auth.status === 'unknown') await auth.restore()
  if (!auth.isAuthenticated) return { name: 'welcome', query: { redirect: to.fullPath } }
  return true
})
