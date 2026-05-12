import React from 'react';
import { Outlet } from 'react-router-dom';

function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div>
      <main className="w-full max-w-full px-3 pt-4 pb-12 md:mx-auto md:w-[80%] md:max-w-none md:px-2 md:pt-6">
        <Outlet />
        {children}
      </main>
    </div>
  );
}

export default Layout;
