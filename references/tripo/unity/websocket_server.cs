// Tripo3D Unity Bridge WebSocket server — supplied-source reference scaffold.
// Requires the official ProtocolConstants, message DTOs, FileTransferManager,
// ModelImporter, LogHelper, Unity Editor, and websocket-sharp dependencies.
// This excerpt is not a complete installable Unity package.

using System;
using System.Text;
using UnityEngine;
using WebSocketSharp;
using WebSocketSharp.Server;

namespace Tripo3D.UnityBridge.Editor
{
    public class WebSocketSharpServer
    {
        private WebSocketServer _server;
        private bool _isRunning;
        private readonly FileTransferManager _transferManager = new FileTransferManager();

        public event Action<bool> OnConnectionStatusChanged;
        public event Action<float> OnProgressUpdate;
        public event Action<string, string, int, int> OnFileTransferStarted;
        public bool IsRunning => _isRunning;

        public void Start()
        {
            if (_isRunning) return;
            try
            {
                TripoWebSocketBehavior.FileTransferManager = _transferManager;
                TripoWebSocketBehavior.OnConnectionChanged = (connected) =>
                    UnityEditor.EditorApplication.delayCall += () => OnConnectionStatusChanged?.Invoke(connected);
                TripoWebSocketBehavior.OnProgressChanged = (progress) =>
                    UnityEditor.EditorApplication.delayCall += () => OnProgressUpdate?.Invoke(progress);
                TripoWebSocketBehavior.OnFileTransferStart = (fileId, fileName, chunkIndex, chunkTotal) =>
                    UnityEditor.EditorApplication.delayCall += () => OnFileTransferStarted?.Invoke(fileId, fileName, chunkIndex, chunkTotal);

                string url = $"ws://{ProtocolConstants.SERVER_HOST}:{ProtocolConstants.SERVER_PORT}";
                _server = new WebSocketServer(url);
                _server.AddWebSocketService<TripoWebSocketBehavior>("/");
                _server.Start();
                _isRunning = true;
                LogHelper.Log($"WebSocket server started on {url}");
            }
            catch (Exception ex)
            {
                LogHelper.Error($"Failed to start server: {ex.Message}");
                Stop();
            }
        }

        public void Stop()
        {
            if (!_isRunning) return;
            try
            {
                _server?.Stop();
                _transferManager.Clear();
                _isRunning = false;
                OnConnectionStatusChanged?.Invoke(false);
                LogHelper.Log("WebSocket server stopped");
            }
            catch (Exception ex)
            {
                LogHelper.Error($"Stop error: {ex.Message}");
            }
        }
    }

    public class TripoWebSocketBehavior : WebSocketBehavior
    {
        public static FileTransferManager FileTransferManager { get; set; }
        public static Action<bool> OnConnectionChanged { get; set; }
        public static Action<float> OnProgressChanged { get; set; }
        public static Action<string, string, int, int> OnFileTransferStart { get; set; }

        protected override void OnOpen()
        {
            LogHelper.Log($"Client connected: {ID}");
            OnConnectionChanged?.Invoke(true);
            var ackMessage = new HandshakeAckMessage
            {
                payload = new HandshakeAckPayload
                {
                    success = true,
                    clientName = ProtocolConstants.CLIENT_NAME,
                    dccVersion = Application.unityVersion,
                    pluginVersion = ProtocolConstants.PROTOCOL_VERSION,
                    protocolVersion = ProtocolConstants.PROTOCOL_VERSION
                }
            };
            Send(JsonUtility.ToJson(ackMessage));
        }

        protected override void OnClose(CloseEventArgs e)
        {
            LogHelper.Log($"Client disconnected: {ID} (Code: {e.Code}, Reason: {e.Reason})");
            OnConnectionChanged?.Invoke(false);
        }

        protected override void OnError(ErrorEventArgs e) => LogHelper.Error(e.Message);

        protected override void OnMessage(MessageEventArgs e)
        {
            try
            {
                if (e.IsText) ProcessTextMessage(e.Data);
                else if (e.IsBinary) ProcessBinaryMessage(e.RawData);
            }
            catch (Exception ex)
            {
                LogHelper.Error($"Message processing error: {ex.Message}");
            }
        }

        private void ProcessTextMessage(string message)
        {
            try
            {
                var baseMessage = JsonUtility.FromJson<WebSocketMessage>(message);
                if (baseMessage.type == ProtocolConstants.MSG_HANDSHAKE)
                {
                    var handshake = JsonUtility.FromJson<HandshakeMessage>(message);
                    LogHelper.Log($"Handshake from {handshake.payload.clientName}");
                }
                else if (baseMessage.type == ProtocolConstants.MSG_PING)
                {
                    Send(JsonUtility.ToJson(new PongMessage()));
                }
            }
            catch (Exception ex)
            {
                LogHelper.Error($"Text message error: {ex.Message}");
            }
        }

        private void ProcessBinaryMessage(byte[] data)
        {
            try
            {
                int jsonEnd = FindJsonEnd(data);
                if (jsonEnd <= 0)
                {
                    SendError("", 0, ProtocolConstants.ERROR_INVALID_JSON);
                    return;
                }
                string jsonString = Encoding.UTF8.GetString(data, 0, jsonEnd);
                var baseMessage = JsonUtility.FromJson<WebSocketMessage>(jsonString);
                if (baseMessage.type == ProtocolConstants.MSG_PING)
                {
                    Send(JsonUtility.ToJson(new PongMessage()));
                    return;
                }
                if (baseMessage.type == ProtocolConstants.MSG_HANDSHAKE) return;
                if (baseMessage.type != ProtocolConstants.MSG_FILE_TRANSFER) return;

                var transferMessage = JsonUtility.FromJson<FileTransferMessage>(jsonString);
                var payload = transferMessage?.payload;
                if (payload == null || string.IsNullOrEmpty(payload.fileId))
                {
                    SendError("", 0, ProtocolConstants.ERROR_INVALID_JSON);
                    return;
                }

                byte[] chunkData = new byte[data.Length - jsonEnd];
                Array.Copy(data, jsonEnd, chunkData, 0, chunkData.Length);
                if (payload.chunkIndex == 0)
                    OnFileTransferStart?.Invoke(payload.fileId, payload.fileName, payload.chunkIndex, payload.chunkTotal);
                OnProgressChanged?.Invoke((float)payload.chunkIndex / payload.chunkTotal);

                FileTransferManager.AddChunk(payload.fileId, payload.fileName, payload.fileType,
                    payload.chunkIndex, payload.chunkTotal, chunkData);
                Send(JsonUtility.ToJson(new FileTransferAckMessage
                {
                    payload = new FileTransferAckPayload
                    {
                        success = true,
                        fileId = payload.fileId,
                        fileIndex = payload.chunkIndex
                    }
                }));

                if (FileTransferManager.IsComplete(payload.fileId))
                {
                    Send(JsonUtility.ToJson(new FileTransferCompleteMessage
                    {
                        payload = new FileTransferCompletePayload
                        {
                            fileId = payload.fileId,
                            status = "importing",
                            message = "File transfer complete, importing model..."
                        }
                    }));
                    byte[] fileData = FileTransferManager.AssembleFile(payload.fileId);
                    FileTransferManager.RemoveSession(payload.fileId);
                    UnityEditor.EditorApplication.delayCall += () =>
                        ProcessReceivedFile(payload.fileId, payload.fileName, payload.fileType, fileData);
                }
            }
            catch (Exception ex)
            {
                LogHelper.Error($"Binary message error: {ex.Message}");
                SendError("", 0, ProtocolConstants.ERROR_PROCESSING);
            }
        }

        private void ProcessReceivedFile(string fileId, string fileName, string fileType, byte[] fileData)
        {
            try
            {
                var importer = new ModelImporter();
                importer.OnProgressUpdate += (progress) => OnProgressChanged?.Invoke(progress);
                bool success = importer.ImportModel(fileId, fileName, fileType, fileData);
                Send(JsonUtility.ToJson(new ImportCompleteMessage
                {
                    payload = new ImportCompletePayload
                    {
                        fileId = fileId,
                        success = success,
                        message = success ? "Model imported successfully" : "Import failed"
                    }
                }));
            }
            catch (Exception ex)
            {
                LogHelper.Error($"Import error: {ex.Message}");
                Send(JsonUtility.ToJson(new ImportCompleteMessage
                {
                    payload = new ImportCompletePayload
                    {
                        fileId = fileId,
                        success = false,
                        message = ex.Message
                    }
                }));
            }
        }

        private void SendError(string fileId, int fileIndex, int code)
        {
            Send(JsonUtility.ToJson(new FileTransferAckMessage
            {
                payload = new FileTransferAckPayload
                {
                    success = false,
                    fileId = fileId,
                    fileIndex = fileIndex,
                    code = code
                }
            }));
        }

        private int FindJsonEnd(byte[] data)
        {
            int braceCount = 0;
            bool inString = false;
            bool escape = false;
            for (int i = 0; i < data.Length; i++)
            {
                if (data[i] >= 128) continue;
                char c = (char)data[i];
                if (escape)
                {
                    escape = false;
                    continue;
                }
                if (c == '\\')
                {
                    escape = true;
                    continue;
                }
                if (c == '"')
                {
                    inString = !inString;
                    continue;
                }
                if (!inString)
                {
                    if (c == '{') braceCount++;
                    else if (c == '}')
                    {
                        braceCount--;
                        if (braceCount == 0) return i + 1;
                    }
                }
            }
            return -1;
        }
    }
}
