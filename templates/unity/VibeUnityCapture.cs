using System;
using System.Collections;
using System.IO;
using System.Text.RegularExpressions;
using UnityEngine;

namespace Vibe.UnityEvidence
{
    public static class VibeUnityCapture
    {
        public static IEnumerator Capture(string evidenceDirectory, string scId, string label)
        {
            if (!Application.isPlaying || Application.isBatchMode)
                throw new InvalidOperationException("Capture requires interactive Play Mode.");
            if (!Regex.IsMatch(scId, @"\ASC-[0-9]{3,}\z"))
                throw new ArgumentException("Expected an SC ID such as SC-001.", nameof(scId));
            if (!Regex.IsMatch(label, @"\A[a-z0-9][a-z0-9_-]*\z"))
                throw new ArgumentException("Use a lowercase filename label.", nameof(label));

            Directory.CreateDirectory(evidenceDirectory);
            yield return new WaitForEndOfFrame();
            var frame = ScreenCapture.CaptureScreenshotAsTexture();
            try
            {
                File.WriteAllBytes(Path.Combine(evidenceDirectory, $"{scId}-{label}.png"), frame.EncodeToPNG());
            }
            finally
            {
                UnityEngine.Object.Destroy(frame);
            }
        }
    }
}
