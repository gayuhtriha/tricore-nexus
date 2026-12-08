import { handlePromoteLatestHttp } from "../_bundle/biolabServer.js";
import sqlWasm from "../_wasm/sql-wasm.wasm";

export const onRequestPost: PagesFunction<any> = async (context) => {
  return handlePromoteLatestHttp(context.request, context.env, sqlWasm);
};
