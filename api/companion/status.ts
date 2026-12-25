import { handleCompanionStatus, type ApiRequest, type ApiResponse } from '../../server/companionHandlers.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleCompanionStatus(req, res);
}
