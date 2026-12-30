import { MotionConfig } from 'framer-motion'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ScrollToTop } from './components/ScrollToTop'
import { AuthProvider } from './context/AuthContext'
import { CallProvider } from './context/CallContext'
import { GlobalCallOverlay } from './components/GlobalCallOverlay'
import { ToastProvider } from './context/ToastContext'
import { AppLayout } from './layouts/AppLayout'
import { DiscoveryLayout } from './layouts/DiscoveryLayout'
import { MainLayout } from './layouts/MainLayout'
import { Chat } from './pages/Chat'
import { Connections } from './pages/Connections'
import { Bookings } from './pages/Bookings'
import { LearningRooms } from './pages/LearningRooms'
import { DashboardPage } from './pages/DashboardPage'
import { EditProfile } from './pages/EditProfile'
import { ExploreMentors } from './pages/ExploreMentors'
import { ExploreMembers } from './pages/ExploreMembers'
import { ExploreSkills } from './pages/ExploreSkills'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { LandingPage } from './pages/LandingPage'
import { LoginPage } from './pages/LoginPage'
import { MentorDetails } from './pages/MentorDetails'
import { MySkills } from './pages/MySkills'
import { NotFoundPage } from './pages/NotFoundPage'
import { ProfileDashboard } from './pages/ProfileDashboard'
import { PublicProfile } from './pages/PublicProfile'
import { RegisterPage } from './pages/RegisterPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { SkillDetails } from './pages/SkillDetails'
import { VerifyEmailPage } from './pages/VerifyEmailPage'
import { GuestOnlyRoute, ProtectedRoute } from './routes/ProtectedRoute'
import { AdminRoute } from './routes/AdminRoute'
import { AdminDashboard } from './pages/AdminDashboard'
import { AIAssistant } from './pages/AIAssistant'

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollToTop />
        <ToastProvider>
          <AuthProvider>
            <CallProvider>
              <GlobalCallOverlay />
              <Routes>
              {/* Public layout */}
              <Route element={<MainLayout />}>
                <Route path="/" element={<LandingPage />} />
                <Route
                  path="/login"
                  element={
                    <GuestOnlyRoute>
                      <LoginPage />
                    </GuestOnlyRoute>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <GuestOnlyRoute>
                      <RegisterPage />
                    </GuestOnlyRoute>
                  }
                />
                <Route path="/verify-email" element={<VerifyEmailPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
              </Route>

              {/* Publicly browsable discovery pages (sidebar when signed in) */}
              <Route element={<DiscoveryLayout />}>
                <Route path="/explore-skills" element={<ExploreSkills />} />
                <Route path="/skills/:id" element={<SkillDetails />} />
                <Route path="/explore-mentors" element={<ExploreMentors />} />
                <Route path="/explore-members" element={<ExploreMembers />} />
                <Route path="/mentors/:id" element={<MentorDetails />} />
                <Route path="/profiles/:id" element={<PublicProfile />} />
              </Route>

              {/* Strictly authenticated workspace layout */}
              <Route
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
                <Route path="/profile" element={<ProfileDashboard />} />
                <Route path="/profile/edit" element={<EditProfile />} />
                <Route path="/my-skills" element={<MySkills />} />
                <Route path="/connections" element={<Connections />} />
                <Route path="/bookings" element={<Bookings />} />
                <Route path="/learning-rooms" element={<LearningRooms />} />
                <Route path="/chat" element={<Chat />} />
                <Route path="/chat/:conversationId" element={<Chat />} />
                <Route path="/ai-assistant" element={<AIAssistant />} />
              </Route>

              <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </CallProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </MotionConfig>
  )
}
