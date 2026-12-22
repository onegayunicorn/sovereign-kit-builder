using UnityEngine;
using System.Collections.Generic;

public class AssetRuntimeSpawner : MonoBehaviour
{
    [System.Serializable] public struct SpawnableAsset { public string assetId; public GameObject prefab; }
    public List<SpawnableAsset> registry = new List<SpawnableAsset>();
    private Dictionary<string, GameObject> lookup;

    private void Awake()
    {
        lookup = new Dictionary<string, GameObject>();
        foreach (var item in registry) if (!lookup.ContainsKey(item.assetId) && item.prefab != null) lookup.Add(item.assetId, item.prefab);
    }

    public GameObject SpawnAsset(string assetId, Vector3 position, Quaternion rotation)
    {
        if (lookup.TryGetValue(assetId, out GameObject prefab)) return Instantiate(prefab, position, rotation);
        Debug.LogError($"[AssetSpawner] Asset ID '{assetId}' is not registered.");
        return null;
    }
}
