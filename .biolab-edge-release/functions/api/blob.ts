import { handleBlobHttp } from "../_bundle/biolabServer.js";

export const onRequestGet: PagesFunction<any> = async (context) => {
  return handleBlobHttp(context.request, context.env);
};
