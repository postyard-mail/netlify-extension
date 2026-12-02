import "./index.css";
import { Surfaces } from "@netlify/sdk/ui/react";
import { NetlifyExtensionUI, SurfaceRoute, SurfaceRouter } from "@netlify/sdk/ui/react/components";
import { createRoot } from "react-dom/client";
import { SiteConfiguration } from "./surfaces/SiteConfiguration.tsx";

createRoot(document.getElementById("root")!).render(
  <NetlifyExtensionUI>
    <SurfaceRouter>
      <SurfaceRoute surface={Surfaces.SiteConfiguration}>
        <SiteConfiguration />
      </SurfaceRoute>
    </SurfaceRouter>
  </NetlifyExtensionUI>,
);
