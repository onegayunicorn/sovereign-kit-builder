using UnityEngine;

public sealed class RotateCube : MonoBehaviour
{
    [SerializeField, Min(0f)] private float degreesPerSecond = 35f;
    private void Update() => transform.Rotate(0f, degreesPerSecond * Time.deltaTime, 0f, Space.World);
}
