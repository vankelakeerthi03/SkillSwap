import axios from 'axios'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

const TOKEN_KEYS = {
  access: 'skillswap_access_token',
  refresh: 'skillswap_refresh_token',
}

export const tokenStorage = {
  getAccess: () => localStorage.getItem(TOKEN_KEYS.access),
  getRefresh: () => localStorage.getItem(TOKEN_KEYS.refresh),
  setTokens: ({ access, refresh }) => {
    if (access) localStorage.setItem(TOKEN_KEYS.access, access)
    if (refresh) localStorage.setItem(TOKEN_KEYS.refresh, refresh)
  },
  clear: () => {
    localStorage.removeItem(TOKEN_KEYS.access)
    localStorage.removeItem(TOKEN_KEYS.refresh)
  },
}

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = tokenStorage.getAccess()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

let refreshPromise = null

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config
    const isAuthRoute =
      originalRequest?.url?.includes('/auth/login/') ||
      originalRequest?.url?.includes('/auth/register/') ||
      originalRequest?.url?.includes('/auth/refresh/')

    if (
      error.response?.status === 401 &&
      !originalRequest?._retry &&
      !isAuthRoute &&
      tokenStorage.getRefresh()
    ) {
      originalRequest._retry = true
      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(`${API_BASE_URL}/auth/refresh/`, {
              refresh: tokenStorage.getRefresh(),
            })
            .then((res) => {
              tokenStorage.setTokens({
                access: res.data.access,
                refresh: res.data.refresh,
              })
              return res.data.access
            })
            .finally(() => {
              refreshPromise = null
            })
        }
        const newAccess = await refreshPromise
        originalRequest.headers.Authorization = `Bearer ${newAccess}`
        return api(originalRequest)
      } catch (refreshError) {
        tokenStorage.clear()
        return Promise.reject(refreshError)
      }
    }

    return Promise.reject(error)
  }
)

export function extractApiError(error, fallback = 'Something went wrong. Please try again.') {
  const data = error?.response?.data
  if (!data) return error?.message || fallback
  if (typeof data === 'string') return data
  if (data.detail) return Array.isArray(data.detail) ? data.detail[0] : data.detail
  if (data.non_field_errors) {
    return Array.isArray(data.non_field_errors) ? data.non_field_errors[0] : data.non_field_errors
  }
  const firstKey = Object.keys(data)[0]
  if (firstKey) {
    const val = data[firstKey]
    const message = Array.isArray(val) ? val[0] : String(val)
    return `${message}`
  }
  return fallback
}

export const authApi = {
  register: (formData) =>
    api.post('/auth/register/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  login: (payload) => api.post('/auth/login/', payload),
  logout: (refresh) => api.post('/auth/logout/', { refresh }),
  me: () => api.get('/auth/me/'),
  verifyEmail: (token) => api.post('/auth/verify-email/', { token }),
  resendVerification: (email) => api.post('/auth/resend-verification/', { email }),
  forgotPassword: (email) => api.post('/auth/forgot-password/', { email }),
  resetPassword: (payload) => api.post('/auth/reset-password/', payload),
}

export const publicApi = {
  getStats: () => api.get('/stats/public/'),
  getHealth: () => api.get('/health/'),
}

export const profilesApi = {
  getMe: () => api.get('/profiles/me/'),
  updateMe: (payload, isMultipart = false) =>
    isMultipart
      ? api.patch('/profiles/me/', payload, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      : api.patch('/profiles/me/', payload),
  getCompletion: () => api.get('/profiles/me/completion/'),
  getDashboardSummary: () => api.get('/profiles/dashboard-summary/'),
  getPublicProfile: (id) => api.get(`/profiles/${id}/`),
  exploreMentors: (params = {}) => api.get('/profiles/explore-mentors/', { params }),
  exploreMembers: (params = {}) => api.get('/profiles/explore-members/', { params }),
  directory: (params = {}) => api.get('/profiles/directory/', { params }),
  getMentorDetail: (id) => api.get(`/profiles/mentors/${id}/`),
}

export const skillsApi = {
  getCategories: () => api.get('/skills/categories/'),
  getMySkills: (params = {}) => api.get('/skills/', { params }),
  createSkill: (payload) => api.post('/skills/', payload),
  updateSkill: (id, payload) => api.patch(`/skills/${id}/`, payload),
  deleteSkill: (id) => api.delete(`/skills/${id}/`),
  explore: (params = {}) => api.get('/skills/explore/', { params }),
  getDetails: (idOrName, params = {}) => api.get(`/skills/${encodeURIComponent(idOrName)}/details/`, { params }),
}

export const matchingApi = {
  getRecommendations: (params = {}) => api.get('/matching/recommendations/', { params }),
}

export const connectionsApi = {
  listAccepted: (params = {}) => api.get('/connections/', { params }),
  listIncoming: (params = {}) => api.get('/connections/incoming/', { params }),
  listOutgoing: (params = {}) => api.get('/connections/outgoing/', { params }),
  sendRequest: (receiverId, message = '') =>
    api.post('/connections/', { receiver_id: receiverId, message }),
  accept: (id) => api.post(`/connections/${id}/accept/`),
  reject: (id) => api.post(`/connections/${id}/reject/`),
  cancel: (id) => api.post(`/connections/${id}/cancel/`),
  remove: (id) => api.delete(`/connections/${id}/`),
  listBlocked: () => api.get('/connections/blocks/'),
  block: (userId) => api.post('/connections/blocks/', { blocked_user_id: userId }),
  unblock: (userId) => api.delete(`/connections/blocks/${userId}/`),
}

export const messagingApi = {
  listConversations: () => api.get('/messaging/conversations/'),
  getConversationByConnection: (connectionId) =>
    api.get(`/messaging/conversations/by-connection/${connectionId}/`),
  getMessages: (conversationId) =>
    api.get(`/messaging/conversations/${conversationId}/messages/`),
  sendMessage: (conversationId, content) =>
    api.post(`/messaging/conversations/${conversationId}/messages/`, { content }),
  deleteMessage: (messageId) => api.delete(`/messaging/messages/${messageId}/`),
}

export const bookingsApi = {
  getSlots: (params = {}) => api.get('/bookings/slots/', { params }),
  createSlot: (payload) => api.post('/bookings/slots/', payload),
  cancelSlot: (id) => api.post(`/bookings/slots/${id}/cancel/`),
  getBookings: () => api.get('/bookings/'),
  createBooking: (payload) => api.post('/bookings/', payload),
  accept: (id, response = '') => api.post(`/bookings/${id}/accept/`, { response }),
  reject: (id, response = '') => api.post(`/bookings/${id}/reject/`, { response }),
  cancel: (id) => api.post(`/bookings/${id}/cancel/`),
  complete: (id) => api.post(`/bookings/${id}/complete/`),
}

export default api


export const learningRoomsApi = {
  listRooms: (params = {}) => api.get('/learning-rooms/', { params }),
  createRoom: (payload) => api.post('/learning-rooms/', payload),
  joinRoom: (id) => api.post(`/learning-rooms/${id}/join/`),
  leaveRoom: (id) => api.post(`/learning-rooms/${id}/leave/`),
  getMembers: (id) => api.get(`/learning-rooms/${id}/members/`),
  getMessages: (id) => api.get(`/learning-rooms/${id}/messages/`),
  getVideoToken: (id) => api.post(`/learning-rooms/${id}/video-token/`),
  sendMessage: (id, content) =>
    api.post(`/learning-rooms/${id}/messages/`, { content }),
}


export const reviewsApi = {
  getReviews: () => api.get('/reviews/'),
  createReview: (payload) => api.post('/reviews/', payload),
}

export const notificationsApi = {
  getNotifications: () => api.get('/notifications/'),
  markRead: (id) => api.post(`/notifications/${id}/read/`),
  markAllRead: () => api.post('/notifications/read-all/'),
  clearRead: () => api.delete('/notifications/clear-read/'),
}




export const adminApi = {
  getDashboard: () => api.get('/administration/dashboard/'),
  getAnalytics: () => api.get('/administration/analytics/'),
  getUsers: (params) => api.get('/administration/users/', { params }),
  setUserVisibility: (userId, is_hidden_by_admin) =>
    api.patch(`/administration/users/${userId}/visibility/`, { is_hidden_by_admin }),
}
