export interface ItAssetDraft {
    assetName: string;
    assetId: string;
    dateAssigned: string;
    dateExpires: string;
    description: string;
}

export interface ItAssetAssignmentPayload {
    employeeId: string;
    employeeName: string;
    assets: ItAssetDraft[];
}

export interface ItAssetRecord {
    id: number;
    employeeId: string;
    employeeName: string;
    assetName: string;
    assetId: string;
    dateAssigned: string;
    dateExpires: string | null;
    description: string | null;
    createdAt: string;
    updatedAt: string;
}

interface ItAssetApiResponse {
    message?: string;
    assets?: ItAssetRecord[];
}

const readJson = async (response: Response): Promise<ItAssetApiResponse> => {
    try {
        return (await response.json()) as ItAssetApiResponse;
    } catch {
        return {};
    }
};

export const createItAssets = async (payload: ItAssetAssignmentPayload) => {
    const response = await fetch('/api/it-assets', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
    });

    const data = await readJson(response);
    if (!response.ok) {
        throw new Error(data.message ?? 'Unable to save IT asset assignments');
    }

    return {
        message: data.message ?? 'IT asset assignments saved',
        assets: data.assets ?? [],
    };
};

export const listItAssets = async (query?: { q?: string; employeeId?: string; assetId?: string }) => {
    const params = new URLSearchParams();
    if (query?.q) params.set('q', query.q);
    if (query?.employeeId) params.set('employeeId', query.employeeId);
    if (query?.assetId) params.set('assetId', query.assetId);

    const search = params.toString();
    const response = await fetch(`/api/it-assets${search ? `?${search}` : ''}`, {
        credentials: 'include',
    });

    const data = await readJson(response);
    if (!response.ok) {
        throw new Error(data.message ?? 'Unable to fetch IT asset assignments');
    }

    return data.assets ?? [];
};
