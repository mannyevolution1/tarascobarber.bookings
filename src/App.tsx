import { lazy, Suspense } from "react";
import { RouterProvider, useRouter } from "./components/Router";
import Layout from "./components/Layout";
import Hero from "./components/Hero";
import Experience from "./components/Experience";
import Services from "./components/Services";
import ServiceAreas from "./components/ServiceAreas";
import HoursPolicies from "./components/HoursPolicies";
import BookAppointment from "./components/BookAppointment";
import Contact from "./components/Contact";

const Admin = lazy(() => import("./components/Admin"));

function AppContent() {
  const { path } = useRouter();

  // Route selector matching requested routes
  const renderPage = () => {
    switch (path) {
      case "/":
        return <Hero />;
      case "/experience":
        return <Experience />;
      case "/services":
        return <Services />;
      case "/areas":
        return <ServiceAreas />;
      case "/hours":
        return <HoursPolicies />;
      case "/book":
        return <BookAppointment />;
      case "/contact":
        return <Contact />;
      case "/admin":
        return (
          <Suspense fallback={<p role="status" className="p-8 text-white">Loading dashboard…</p>}>
            <Admin />
          </Suspense>
        );
      default:
        return <Hero />;
    }
  };

  return <Layout>{renderPage()}</Layout>;
}

export default function App() {
  return (
    <RouterProvider>
      <AppContent />
    </RouterProvider>
  );
}
