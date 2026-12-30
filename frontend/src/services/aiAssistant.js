import api from './api'

export const aiAssistantApi = {
  chat: (message) => api.post('/ai/chat/', { message }),
}
