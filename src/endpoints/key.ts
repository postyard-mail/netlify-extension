import { withNetlifySDKContext } from "@netlify/sdk/ui/functions";
import { handleKey } from "../server/key.ts";

export const config = { path: "/api/key" };

export default withNetlifySDKContext((request, { auth, client, siteId, teamId }) =>
  handleKey(request, { client, siteId, teamId, netlifyToken: auth.netlifyToken }),
);
