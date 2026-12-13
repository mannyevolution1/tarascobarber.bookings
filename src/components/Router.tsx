import React, { createContext, useContext, useState, useEffect } from "react";

interface RouterContextType {
  path: string;
  navigate: (to: string) => void;
}

const RouterContext = createContext<RouterContextType | undefined>(undefined);

export function RouterProvider({ children }: { children: React.ReactNode }) {
  // Support either path routing or hash routing. Hash-routing is bulletproof for static Vercel builds.
  const [path, setPath] = useState(() => {
    // Check if path is explicitly /admin
    if (window.location.pathname === "/admin") {
      return "/admin";
    }
    const hash = window.location.hash;
    return hash ? hash.slice(1) : "/";
  });

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      setPath(hash ? hash.slice(1) : "/");
    };

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const navigate = (to: string) => {
    window.location.hash = to;
    setPath(to);
  };

  return (
    <RouterContext.Provider value={{ path, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter() {
  const context = useContext(RouterContext);
  if (!context) throw new Error("useRouter must be used within RouterProvider");
  return context;
}

interface LinkProps {
  to: string;
  children?: React.ReactNode;
  className?: string;
  id?: string;
  title?: string;
  key?: string | number;
}

export function Link({ to, children, className, id, title }: LinkProps) {
  const { navigate } = useRouter();
  return (
    <a
      id={id}
      href={`#${to}`}
      onClick={(e) => {
        e.preventDefault();
        navigate(to);
      }}
      className={className}
      title={title}
    >
      {children}
    </a>
  );
}
