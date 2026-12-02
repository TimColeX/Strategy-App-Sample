// GET /api/where → {"country":"CA"}: the visitor's country as Cloudflare sees it
// (two letters only; no IP address or finer location is returned or kept).
// The app asks once a day and adds the code to its anonymous "app opened" count.
export const onRequestGet = ({ request }) => {
  const c = request.cf && typeof request.cf.country === "string" && /^[A-Z]{2}$/.test(request.cf.country) && request.cf.country !== "XX" && request.cf.country !== "T1" ? request.cf.country : null;
  return new Response(JSON.stringify({ country: c }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
};
