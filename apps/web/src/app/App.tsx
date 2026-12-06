import { Toaster } from "react-hot-toast";
import { createBrowserRouter, Link, Outlet, RouterProvider } from "react-router";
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
      className="fixed inset-0 z-50 grid place-items-center bg-zinc-950/90 px-4"
      role="alertdialog"
      aria-modal
    >
      <div className="max-w-sm rounded-xl bg-zinc-800 p-6 text-center">
        <h2 className="mb-2 font-extrabold text-xl">Playing in another tab</h2>
        <p className="mb-5 text-sm text-zinc-300">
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
      className="fixed inset-x-0 top-0 z-50 bg-amber-500 py-1 text-center font-semibold text-sm text-zinc-950"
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
        position="bottom-left"
        toastOptions={{
          duration: 3500,
          style: { background: "#27272a", color: "#fafafa", borderRadius: "8px" },
        }}
      />
    </>
  );
}

function NotFound() {
  return (
    <main className="grid h-dvh place-items-center text-center">
      <div>
        <h1 className="mb-2 font-extrabold text-2xl">Page not found</h1>
        <Link to="/" className="text-primary-strong underline">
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
