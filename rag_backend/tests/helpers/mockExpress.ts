/** Minimal Express req/res mocks so HRMS controller functions can be tested
 * directly (real business logic, real DB via env-pointed prisma singleton)
 * without spinning up the full app/HTTP stack. */

export function createMockRes() {
    const res: any = {};
    res.statusCode = 200;
    res.body = undefined;
    res.headers = {} as Record<string, string>;
    res.status = (code: number) => {
        res.statusCode = code;
        return res;
    };
    res.json = (payload: any) => {
        res.body = payload;
        return res;
    };
    res.send = (payload: any) => {
        res.body = payload;
        return res;
    };
    res.setHeader = (key: string, value: string) => {
        res.headers[key] = value;
        return res;
    };
    return res;
}

export function createMockReq(overrides: Record<string, any> = {}): any {
    return {
        params: {},
        query: {},
        body: {},
        headers: {},
        ip: "127.0.0.1",
        user: undefined,
        employee: null,
        directReportEmpnos: new Set<string>(),
        ...overrides,
    };
}
