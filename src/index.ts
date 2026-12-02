import { NetlifyExtension } from "@netlify/sdk";

// Only a settings page and its endpoint: nothing runs in the builds of a site.
export const extension = new NetlifyExtension();
