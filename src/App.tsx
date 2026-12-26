import { useEffect, useRef, type ReactNode } from 'react'
import { HashRouter, Routes, Route, NavLink, useLocation } from 'react-router-dom'
import MenuSetListPage from './pages/MenuSetListPage'
import MenuSetDetailPage from './pages/MenuSetDetailPage'
import SimpleListPage from './pages/SimpleListPage'
import NewMenuSetPage from './pages/NewMenuSetPage'
import DailyMenuListPage from './pages/DailyMenuListPage'
import DailyMenuPage from './pages/DailyMenuPage'
import KondateBulkPage from './pages/KondateBulkPage'
import WorkBulkPage from './pages/WorkBulkPage'
import KenshokuBulkPage from './pages/KenshokuBulkPage'
import NisshiBulkPage from './pages/NisshiBulkPage'
import SimulatePage from './pages/SimulatePage'
import StaffWeekPage from './pages/StaffWeekPage'
import WsSettingsPage from './pages/WsSettingsPage'
import StaffMasterPage from './pages/StaffMasterPage'
import LoginPage from './pages/LoginPage'
import LoginBar from './components/LoginBar'
import ErrorBoundary from './components/ErrorBoundary'
import { useAuth } from './hooks/useAuth'
import { useKitchenLabel } from './hooks/useKitchenLabel'
import { confirmLeave } from './lib/unsavedGuard'

// 上のタブ・職員・連携へ移る前に、保存していない入力があれば確かめる（2026-11-28 点検 中4）
const guardLeave = (e: { preventDefault: () => void }) => {
  if (!confirmLeave()) e.preventDefault()
}

function Tab({ to, children }: { to: string; children: ReactNode }) {
  return (
    <NavLink
      to={to}
      end
      onClick={guardLeave}
      className={({ isActive }) =>
        `inline-flex items-center whitespace-nowrap shrink-0 min-h-[44px] px-3 sm:px-4 text-sm font-medium border-b-2 ${
          isActive ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500'
        }`
      }
    >
      {children}
    </NavLink>
  )
}

function Nav() {
  return (
    <nav className="bg-white border-b flex gap-1 px-2 overflow-x-auto print:hidden">
      {/* 介護ツールのメニューへ戻る（2026-12-25 本人の指示）。書きかけがある時はほかのタブと同じく確かめる */}
      <a
        href="../care-tools/"
        onClick={guardLeave}
        className="inline-flex sm:hidden items-center whitespace-nowrap shrink-0 min-h-[44px] px-3 text-[15px] font-medium border-b-2 border-transparent text-slate-700"
      >
        ← メニュー
      </a>
      <Tab to="/">献立一覧</Tab>
      <Tab to="/days">作業指示書</Tab>
      <Tab to="/work-print">作業指示書印刷</Tab>
      <Tab to="/kenshoku-print">検食簿</Tab>
      <Tab to="/nisshi-print">給食日誌</Tab>
      <Tab to="/kondate">献立掲示</Tab>
      <Tab to="/simulate">シミュ</Tab>
    </nav>
  )
}

// ヘッダの施設名表記。ログイン後にDB（app_settings）から届いた値へ差し替わる（未取得時は
// env→汎用表記）。ログイン済みの枝でだけマウントされるよう小コンポーネントに切り出している
// ＝ログイン前に取得を試みない（RLS で読めないため）。DOM・クラスは従来と同一。
function KitchenLabelLine() {
  const label = useKitchenLabel()
  return <p className="app-hdr-sub text-xs">{label}</p>
}

// 認証ゲート: ready 待ち→未ログインは LoginPage→ログイン済みのみアプリ本体
function AppShell() {
  const { session, ready } = useAuth()
  const location = useLocation()
  // ログアウトした・別の人に替わった時は読み込み直す。前の人の連携設定・職員の名簿・在籍数のメモリの控えを
  // 次の人へ持ち越さない（ログイン画面へ戻るだけでは控えが残っていた＝2026-11-28 点検 低6）
  const uidRef = useRef<string | null>(null)
  const uid = ready ? session?.user?.id ?? null : undefined
  useEffect(() => {
    if (uid === undefined) return
    if (uidRef.current !== null && uidRef.current !== uid) {
      window.location.reload()
      return
    }
    uidRef.current = uid
  }, [uid])
  if (!ready) {
    return <div className="min-h-screen bg-slate-100 flex items-center justify-center text-slate-400">読み込み中…</div>
  }
  if (!session) {
    return <LoginPage />
  }
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="app-hdr px-4 py-3 print:hidden flex items-center justify-between">
        {/* 介護ツールのメニューへ戻る（2026-12-25 本人の指示・ほかのアプリと同じく左上）。書きかけがある時はほかのタブと同じく確かめる。
            iPhone の幅では帯に余りが無いので、下の並びの先頭に出す */}
        <a href="../care-tools/" onClick={guardLeave} className="app-hdr-btn hidden sm:inline-flex items-center min-h-[44px] px-3 mr-3 text-[15px] whitespace-nowrap shrink-0">
          ← メニュー
        </a>
        <div className="mr-auto">
          <h1 className="text-base min-[390px]:text-lg font-bold min-[360px]:whitespace-nowrap">厨房メニュー管理</h1>
          <KitchenLabelLine />
        </div>
        <div className="flex items-center gap-2 min-[390px]:gap-3">
          {/* 職員マスタ・連携設定への小さなリンク。ヘッダーは print:hidden 済みのため印刷影響なし */}
          <NavLink
            to="/staff-master"
            onClick={guardLeave}
            title="職員マスタ（検食者・調理員の候補）"
            className={({ isActive }) => `inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-sm whitespace-nowrap ${isActive ? 'font-bold underline' : ''}`}
          >
            職員
          </NavLink>
          <NavLink
            to="/ws-settings"
            onClick={guardLeave}
            title="連携設定"
            className={({ isActive }) => `inline-flex items-center justify-center min-h-[44px] min-w-[44px] text-sm whitespace-nowrap ${isActive ? 'font-bold underline' : ''}`}
          >
            連携
          </NavLink>
          <LoginBar />
        </div>
      </header>
      <Nav />
      {/* 画面は max-w-5xl 中央。印刷時のみ上限解除＝A3献立表を用紙幅いっぱいに（A4帳票は元々用紙幅で頭打ちのため影響なし。paddingは触らずA4帳票を完全保護） */}
      <main className="p-3 max-w-5xl mx-auto print:max-w-none">
        {/* 描画例外でアプリ全体が白画面化しないよう境界で包む。ヘッダ/ナビは境界の外側で生存し、
            resetKey に現在パスを渡すことで別画面へ移動すれば自動復帰する（不要な再マウントは起こさない） */}
        <ErrorBoundary resetKey={location.pathname}>
          <Routes>
            <Route path="/" element={<MenuSetListPage />} />
            <Route path="/set/:id" element={<MenuSetDetailPage />} />
            <Route path="/snacks" element={<SimpleListPage type="snack" title="おやつ" />} />
            <Route path="/sides" element={<SimpleListPage type="side" title="副菜" />} />
            <Route path="/days" element={<DailyMenuListPage />} />
            <Route path="/day/:date" element={<DailyMenuPage />} />
            <Route path="/kondate" element={<KondateBulkPage />} />
            <Route path="/staff-week" element={<StaffWeekPage />} />
            <Route path="/work-print" element={<WorkBulkPage />} />
            <Route path="/kenshoku-print" element={<KenshokuBulkPage />} />
            <Route path="/nisshi-print" element={<NisshiBulkPage />} />
            <Route path="/simulate" element={<SimulatePage />} />
            <Route path="/staff-master" element={<StaffMasterPage />} />
            <Route path="/ws-settings" element={<WsSettingsPage />} />
            <Route path="/new" element={<NewMenuSetPage />} />
          </Routes>
        </ErrorBoundary>
      </main>
    </div>
  )
}

export default function App() {
  return (
    <HashRouter>
      <AppShell />
    </HashRouter>
  )
}
