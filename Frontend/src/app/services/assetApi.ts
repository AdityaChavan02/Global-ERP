export const getAllAssetAssignments = async () => {
  try {
    const response = await fetch('/api/assets/assignments');
    if (!response.ok) {
      throw new Error(`Error: ${response.status}`);
    }
    const data = await response.json();
    return Array.isArray(data) ? data : data.data || [];
  } catch (error) {
    console.error('Failed to fetch asset assignments:', error);
    return [];
  }
};
