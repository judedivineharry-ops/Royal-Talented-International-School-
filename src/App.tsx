import { useEffect, useState } from 'react';
import { AuthPortal } from './components/AuthPortal';
import { LayoutShell } from './components/LayoutShell';
import { PublicWebsiteView } from './components/PublicWebsiteView';
import { AcademicsModule } from './components/modules/AcademicsModule';
import { AdmissionsModule } from './components/modules/AdmissionsModule';
import { AnnouncementsModule } from './components/modules/AnnouncementsModule';
import { AttendanceModule } from './components/modules/AttendanceModule';
import { ClassesSubjectsModule } from './components/modules/ClassesSubjectsModule';
import { DashboardModule } from './components/modules/DashboardModule';
import { ElearningModule } from './components/modules/ElearningModule';
import { ExamsModule } from './components/modules/ExamsModule';
import { FinanceModule } from './components/modules/FinanceModule';
import { LibraryModule } from './components/modules/LibraryModule';
import { ParentPortalModule } from './components/modules/ParentPortalModule';
import { ParentsModule } from './components/modules/ParentsModule';
import { ReportCardsModule } from './components/modules/ReportCardsModule';
import { ReportsModule } from './components/modules/ReportsModule';
import { RolesModule } from './components/modules/RolesModule';
import { SettingsModule } from './components/modules/SettingsModule';
import { StaffModule } from './components/modules/StaffModule';
import { StudentPortalModule } from './components/modules/StudentPortalModule';
import { StudentsModule } from './components/modules/StudentsModule';
import { TransportModule } from './components/modules/TransportModule';
import { WebsiteContentModule } from './components/modules/WebsiteContentModule';
import {
  apiRequest,
  applyThemeMode,
  getStoredTheme,
  setAuthToken,
  setUnauthorizedHandler,
} from './lib/api';
import { AdminRole, AuthUser, ModuleKey } from './types/school';

function getDefaultModuleForUser(u: AuthUser): ModuleKey {
  if (u.effectiveRole === 'Parent' && (u.permissions['parent-portal']?.length ?? 0) > 0) {
    return 'parent-portal';
  }
  if (u.effectiveRole === 'Student' && (u.permissions['student-portal']?.length ?? 0) > 0) {
    return 'student-portal';
  }
  return 'dashboard';
}

export default function App() {
  const [authStatus, setAuthStatus] = useState<{
    checked: boolean;
    initialized: boolean;
    envPasscodeConfigured: boolean;
  }>({ checked: false, initialized: false, envPasscodeConfigured: false });

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [viewPublicSite, setViewPublicSite] = useState(false);
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => getStoredTheme());

  useEffect(() => {
    applyThemeMode(themeMode);
  }, [themeMode]);

  const toggleTheme = () => {
    setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const checkSessionAndStatus = async () => {
    try {
      const status = await apiRequest<{
        initialized: boolean;
        envPasscodeConfigured: boolean;
      }>('/api/auth/status');

      try {
        const me = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/me');
        if (me?.token && me?.user) {
          setAuthToken(me.token);
          setUser(me.user);
          setActiveModule(getDefaultModuleForUser(me.user));
        }
      } catch {
        // No remembered session active; user will see AuthPortal
      }

      setAuthStatus({
        checked: true,
        initialized: status.initialized,
        envPasscodeConfigured: status.envPasscodeConfigured,
      });
    } catch {
      setAuthStatus({ checked: true, initialized: false, envPasscodeConfigured: false });
    }
  };

  useEffect(() => {
    checkSessionAndStatus();
    setUnauthorizedHandler((msg) => {
      setUser(null);
      setActiveModule('dashboard');
      setAuthNotice(msg || 'Your session expired or was ended. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const canAccess = (mod: ModuleKey) => (user?.permissions[mod]?.length ?? 0) > 0;

  const handleSwitchPreviewRole = async (role: AdminRole) => {
    const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/preview-role', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setAuthToken(res.token);
    setUser(res.user);
    if ((res.user.permissions[activeModule]?.length ?? 0) === 0) {
      setActiveModule(getDefaultModuleForUser(res.user));
    }
  };

  const handleSignOut = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed with local cleanup even if network call already expired
    }
    setAuthToken(null);
    setUser(null);
    setActiveModule('dashboard');
    setAuthNotice('You have signed out securely.');
    checkSessionAndStatus();
  };

  if (viewPublicSite) {
    return (
      <PublicWebsiteView
        portalLabel={user ? 'Return to Management System' : 'Portal Sign In'}
        themeMode={themeMode}
        onToggleTheme={toggleTheme}
        onEnterPortal={() => setViewPublicSite(false)}
      />
    );
  }

  if (!authStatus.checked) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] dark:bg-slate-950 flex items-center justify-center text-sm text-slate-600 dark:text-slate-300">
        Verifying ROYAL TALENTED INTERNATIONAL SCHOOL session...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPortal
        initialized={authStatus.initialized}
        envPasscodeConfigured={authStatus.envPasscodeConfigured}
        initialNotice={authNotice}
        onAuthenticated={(authenticatedUser) => {
          setAuthNotice(null);
          setUser(authenticatedUser);
          setActiveModule(getDefaultModuleForUser(authenticatedUser));
        }}
        onViewPublicSite={() => setViewPublicSite(true)}
      />
    );
  }

  const perms = user.permissions[activeModule] ?? [];

  const renderModule = () => {
    if (!canAccess(activeModule)) {
      return (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center">
          <p className="text-sm font-medium text-[#0B1F3A] dark:text-slate-100">
            Your current role ({user.effectiveRole}) does not have access to this module.
          </p>
        </div>
      );
    }

    switch (activeModule) {
      case 'dashboard':
        return <DashboardModule onNavigate={setActiveModule} canAccess={canAccess} />;
      case 'parent-portal':
        return <ParentPortalModule />;
      case 'student-portal':
        return <StudentPortalModule />;
      case 'students':
        return <StudentsModule permissions={perms} />;
      case 'staff':
        return <StaffModule permissions={perms} />;
      case 'classes':
        return <ClassesSubjectsModule permissions={perms} />;
      case 'academics':
        return <AcademicsModule permissions={perms} />;
      case 'attendance':
        return <AttendanceModule permissions={perms} />;
      case 'exams':
        return <ExamsModule permissions={perms} />;
      case 'report-cards':
        return <ReportCardsModule permissions={perms} />;
      case 'elearning':
        return <ElearningModule permissions={perms} />;
      case 'finance':
        return <FinanceModule permissions={perms} />;
      case 'admissions':
        return <AdmissionsModule permissions={perms} />;
      case 'library':
        return <LibraryModule permissions={perms} />;
      case 'transport':
        return <TransportModule permissions={perms} />;
      case 'parents':
        return <ParentsModule permissions={perms} />;
      case 'announcements':
        return <AnnouncementsModule permissions={perms} />;
      case 'reports':
        return <ReportsModule />;
      case 'website':
        return (
          <WebsiteContentModule
            permissions={perms}
            onPreviewWebsite={() => setViewPublicSite(true)}
          />
        );
      case 'roles':
        return <RolesModule permissions={perms} currentUserRole={user.effectiveRole} />;
      case 'settings':
        return <SettingsModule permissions={perms} currentUserRole={user.effectiveRole} />;
      default:
        return <DashboardModule onNavigate={setActiveModule} canAccess={canAccess} />;
    }
  };

  return (
    <LayoutShell
      user={user}
      activeModule={activeModule}
      themeMode={themeMode}
      onToggleTheme={toggleTheme}
      onSelectModule={setActiveModule}
      onSwitchPreviewRole={handleSwitchPreviewRole}
      onOpenPublicSite={() => setViewPublicSite(true)}
      onSignOut={handleSignOut}
    >
      {renderModule()}
    </LayoutShell>
  );
}
