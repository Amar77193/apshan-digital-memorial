import {
  handleVisitorInfo,
  type VisitorApiRequest,
  type VisitorApiResponse,
} from '../../server/visitorHandlers.ts';

export default async function handler(req: VisitorApiRequest, res: VisitorApiResponse) {
  await handleVisitorInfo(req, res);
}
