import { handleActionsHttp } from "./_bundle/biolabServer.js";
import sqlWasm from "./_wasm/sql-wasm.wasm";

export const onRequestPost: PagesFunction<any> = async (context) => {
  return handleActionsHttp(context.request, context.env, sqlWasm);
};
