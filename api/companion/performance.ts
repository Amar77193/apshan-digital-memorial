import { handleCompanionPerformance, type ApiRequest, type ApiResponse } from '../../server/companionHandlers.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleCompanionPerformance(req, res);
}
