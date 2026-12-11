import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { AuthProvider } from './features/auth/AuthContext';
import { AuthPage } from './features/auth/AuthPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { ZaraChatPage } from './features/chat/ZaraChatPage';
import { LearnAnythingPage } from './features/learning/LearnAnythingPage';
import { NotesPage } from './features/notes/NotesPage';
import { ResearchPage } from './features/research/ResearchPage';
import { LibraryPage } from './features/library/LibraryPage';
import { PracticePage } from './features/practice/PracticePage';
import { VideoStudioPage } from './features/video-studio/VideoStudioPage';
import { QuizzesPage } from './features/quizzes/QuizzesPage';
import { FlashcardsPage } from './features/flashcards/FlashcardsPage';
import { CodeMentorPage } from './features/code-mentor/CodeMentorPage';
import { PlannerPage } from './features/planner/PlannerPage';
import { CareerPage } from './features/career/CareerPage';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/zara" element={<ZaraChatPage />} />
            <Route path="/learn" element={<LearnAnythingPage />} />
            <Route path="/video-studio" element={<VideoStudioPage />} />
            <Route path="/practice" element={<PracticePage />} />
            <Route path="/notes" element={<NotesPage />} />
            <Route path="/quizzes" element={<QuizzesPage />} />
            <Route path="/flashcards" element={<FlashcardsPage />} />
            <Route path="/code-mentor" element={<CodeMentorPage />} />
            <Route path="/research" element={<ResearchPage />} />
            <Route path="/planner" element={<PlannerPage />} />
            <Route path="/career" element={<CareerPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
