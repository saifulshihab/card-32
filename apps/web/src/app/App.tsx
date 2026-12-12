import { Toaster } from "react-hot-toast";
import {
  createBrowserRouter,
  Link,
  Navigate,
  Outlet,
  RouterProvider,
  useParams,
} from "react-router";
import { LandingPage } from "../features/landing/LandingPage";
import { resumeSession } from "../net/actions";
import { useGame } from "../store/gameStore";
import { Button } from "../ui/Button";

/** Shown when this session was opened in another tab, which now holds the connection. */
function ReplacedOverlay() {
  const replaced = useGame((s) => s.replaced);
  if (!replaced) return null;
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-ground/90 px-4"
      role="alertdialog"
      aria-modal
    >
      <div className="max-w-sm rounded-2xl border border-line bg-panel p-6 text-center">
        <h2 className="mb-2 font-extrabold text-xl">Playing in another tab</h2>
        <p className="mb-5 text-soft text-sm">
          This game was opened somewhere else, so this tab stopped. You can carry on here instead.
        </p>
        <Button variant="primary" onClick={resumeSession}>
          Play in this tab
        </Button>
      </div>
    </div>
  );
}

function ReconnectingBanner() {
  const show = useGame((s) => s.session !== null && s.connection === "reconnecting");
  if (!show) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 bg-gold py-1 text-center font-semibold text-ink text-sm"
    >
      Connection lost. Reconnecting… Your seat is kept for a minute.
    </div>
  );
}

function Shell() {
  return (
    <>
      <Outlet />
      <ReconnectingBanner />
      <ReplacedOverlay />
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 3500,
          style: {
            background: "#1a2e27",
            color: "#eaf2ee",
            border: "1px solid #284139",
            borderRadius: "12px",
          },
          success: { iconTheme: { primary: "#34d399", secondary: "#0b1512" } },
          error: { iconTheme: { primary: "#f0715a", secondary: "#0b1512" } },
        }}
      />
    </>
  );
}

/** An invite link (/join/CODE): pick a nickname if needed, then ask the host for a seat. */
function InviteLink() {
  const { code = "" } = useParams();
  return <Navigate to={`/play?join=${encodeURIComponent(code.toUpperCase())}`} replace />;
}

function NotFound() {
  return (
    <main className="grid h-dvh place-items-center text-center">
      <div>
        <h1 className="mb-2 font-extrabold text-2xl">Page not found</h1>
        <Link to="/" className="text-accent underline">
          Go to the home page
        </Link>
      </div>
    </main>
  );
}

export const routes = [
  {
    element: <Shell />,
    children: [
      { path: "/", element: <LandingPage /> },
      // The lobby and table are loaded on demand, so the home page stays light.
      {
        path: "/play",
        lazy: async () => ({ Component: (await import("../features/play/PlayPage")).PlayPage }),
      },
      { path: "/join/:code", element: <InviteLink /> },
      {
        path: "/room/:code",
        lazy: async () => ({ Component: (await import("../features/room/RoomPage")).RoomPage }),
      },
      { path: "*", element: <NotFound /> },
    ],
  },
];

const router = createBrowserRouter(routes);

export function App() {
  return <RouterProvider router={router} />;
}
