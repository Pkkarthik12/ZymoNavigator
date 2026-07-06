#!/usr/bin/env python3
"""
ZymoNavigator - Edge AI Model Training
Chemometric calibration and fermentation stage classifier for the ZymoBrain core.
Trains a lightweight Neural Network in PyTorch to map 12-channel spectrometer
reflectance intensities to pH, Ethanol concentration, and Fermentation Phase.
"""

import numpy as np
import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import DataLoader, TensorDataset

# --- 1. Synthesize Mock Calibration Data ---
# In real production, this dataset is compiled from gas chromatograph (GC-FID)
# and chemical bench pH-meters coupled with the micro-spectrometer readings.
def generate_calibration_data(num_samples=2000):
    np.random.seed(42)
    # Inputs: 12-channel reflectance intensities (scaled 0.0 - 1.0)
    X = np.random.rand(num_samples, 12).astype(np.float32)
    
    # Target variables
    # pH (strongly correlated with channel 2 and 5 indicators)
    ph = 6.0 - (X[:, 2] * 2.0 + X[:, 5] * 0.8) + np.random.normal(0, 0.05, num_samples)
    ph = np.clip(ph, 2.8, 6.5).astype(np.float32)
    
    # Ethanol % (correlated with near-infrared channels 9, 10, 11)
    ethanol = (X[:, 10] * 5.0 + X[:, 11] * 2.5) * (6.5 - ph) / 6.5 + np.random.normal(0, 0.1, num_samples)
    ethanol = np.clip(ethanol, 0.0, 7.5).astype(np.float32)
    
    # Fermentation phase classification labels:
    # 0: Lag Phase, 1: Log (Active) Phase, 2: Stationary (Peak) Phase
    phase = np.zeros(num_samples, dtype=np.int64)
    phase[ph < 5.0] = 1
    phase[ph < 4.0] = 2
    
    y_reg = np.stack([ph, ethanol], axis=1) # Shape: (N, 2)
    return X, y_reg, phase

# --- 2. Define Lightweight Multi-task Network ---
class ZymoBrainModel(nn.Module):
    def __init__(self):
        super(ZymoBrainModel, self).__init__()
        # Shared encoder (very small for tiny edge devices)
        self.shared = nn.Sequential(
            nn.Linear(12, 16),
            nn.ReLU(),
            nn.Linear(16, 8),
            nn.ReLU()
        )
        # Regression head: predicts [pH, Ethanol]
        self.regression_head = nn.Linear(8, 2)
        # Classification head: predicts fermentation phase probabilities
        self.classification_head = nn.Linear(8, 3)

    def forward(self, x):
        features = self.shared(x)
        reg_out = self.regression_head(features)
        class_out = self.classification_head(features)
        return reg_out, class_out

# --- 3. Model Training Pipeline ---
def train_model():
    print("Generating biological calibration datasets...")
    X, y_reg, y_class = generate_calibration_data()
    
    # Split train/val
    split = int(0.8 * len(X))
    train_x, val_x = torch.tensor(X[:split]), torch.tensor(X[split:])
    train_y_reg, val_y_reg = torch.tensor(y_reg[:split]), torch.tensor(y_reg[split:])
    train_y_class, val_y_class = torch.tensor(y_class[:split]), torch.tensor(y_class[split:])
    
    train_dataset = TensorDataset(train_x, train_y_reg, train_y_class)
    train_loader = DataLoader(train_dataset, batch_size=32, shuffle=True)
    
    model = ZymoBrainModel()
    criterion_reg = nn.MSELoss()
    criterion_class = nn.CrossEntropyLoss()
    optimizer = optim.Adam(model.parameters(), lr=0.005)
    
    print("Training ZymoBrain multi-task edge network...")
    epochs = 40
    for epoch in range(epochs):
        model.train()
        total_loss = 0
        for batch_x, batch_y_reg, batch_y_class in train_loader:
            optimizer.zero_grad()
            pred_reg, pred_class = model(batch_x)
            
            loss_reg = criterion_reg(pred_reg, batch_y_reg)
            loss_class = criterion_class(pred_class, batch_y_class)
            loss = loss_reg * 1.5 + loss_class # Joint loss weighting
            
            loss.backward()
            optimizer.step()
            total_loss += loss.item()
            
        if (epoch + 1) % 10 == 0:
            model.eval()
            with torch.no_grad():
                val_reg, val_class = model(val_x)
                val_loss_reg = criterion_reg(val_reg, val_y_reg).item()
                acc = (val_class.argmax(dim=1) == val_y_class).float().mean().item()
                print(f"Epoch {epoch+1:02d}/{epochs:02d} | Train Loss: {total_loss/len(train_loader):.4f} | Val RMSE (pH/Eth): {np.sqrt(val_loss_reg):.4f} | Phase Acc: {acc*100:.2f}%")

    # --- 4. Exporting to C/C++ Header for ESP32 ---
    print("\nExporting weights to ESP32 configuration header...")
    # Extract weights to write a mock header file
    weights_dict = model.state_dict()
    header_content = """/* ZymoBrain Edge-ML Model Weights (Auto-Generated) */\n#ifndef ZYMOBRAIN_WEIGHTS_H\n#define ZYMOBRAIN_WEIGHTS_H\n\n"""
    
    for name, tensor in weights_dict.items():
        arr = tensor.cpu().numpy()
        arr_shape = arr.shape
        flat_arr = arr.flatten()
        
        # Format C array declaration
        name_clean = name.replace('.', '_')
        header_content += f"const float {name_clean}[] = {{\n    "
        header_content += ", ".join([f"{val:.6f}f" for val in flat_arr])
        header_content += "\n};\n\n"
        
    header_content += "#endif // ZYMOBRAIN_WEIGHTS_H\n"
    
    with open("../firmware/ZymoBrain_Weights.h", "w") as f:
        f.write(header_content)
    print("Successfully exported ZymoBrain_Weights.h in firmware directory!")

if __name__ == "__main__":
    train_model()
