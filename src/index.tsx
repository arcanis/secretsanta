import './index.css';
import './i18n/config';
import '@fontsource/cherry-swash/400.css';
import '@fontsource/cherry-swash/700.css';
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider, useNavigate, useSearchParams } from "react-router-dom";
import { Home } from './pages/Home';
import { Pairing } from './pages/Pairing';
import { OnlineParticipant } from './pages/OnlineParticipant';
import { OnlineAdmin } from './pages/OnlineAdmin';
import { useEffect } from 'react';

function Redirect({ to }: { to: string }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    navigate(`${to}?${searchParams.toString()}`);
  }, []);

  return null;
}

const router = createBrowserRouter([{
  path: "/",
  element: <Home />,
}, {
  path: "/pairing",
  element: <Pairing />,
}, {
  path: "/p/:token",
  element: <OnlineParticipant />,
}, {
  path: "/admin/:token",
  element: <OnlineAdmin />,
}, {
  path: "/pairing.html",
  element: <Redirect to="/pairing" />
}], {
  basename: import.meta.env.BASE_URL,
});

const root = createRoot(document.getElementById("root")!);
root.render(
  <RouterProvider router={router} />
); 