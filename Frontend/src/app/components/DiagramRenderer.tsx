import React from "react";

export type DiagramType =
  | "nbc-door-elevation"
  | "nbc-staircase-section"
  | "midc-setback-plan"
  | "nbc-room-layout"
  | "nbc-window-elevation"
  | "midc-industrial-layout";

interface DiagramRendererProps {
  type: DiagramType;
}

const DiagramRenderer: React.FC<DiagramRendererProps> = ({ type }) => {
  const renderDiagram = () => {
    switch (type) {
      case "nbc-door-elevation":
        return <NBCDoorElevation />;
      case "nbc-staircase-section":
        return <NBCStaircaseSection />;
      case "midc-setback-plan":
        return <MIDCSetbackPlan />;
      case "nbc-room-layout":
        return <NBCRoomLayout />;
      case "nbc-window-elevation":
        return <NBCWindowElevation />;
      case "midc-industrial-layout":
        return <MIDCIndustrialLayout />;
      default:
        return null;
    }
  };

  return (
    <div className="w-full my-4 p-6 bg-card border border-border rounded-xl shadow-sm">
      {renderDiagram()}
    </div>
  );
};

// NBC Door Elevation Diagram
const NBCDoorElevation: React.FC = () => {
  return (
    <div className="flex flex-col items-center">
      <h3 className="text-section font-semibold mb-4" style={{ color: "#010073" }}>
        NBC 2016 - Standard Door Elevation
      </h3>
      <svg width="400" height="500" viewBox="0 0 400 500" className="border border-border">
        {/* Door frame */}
        <rect x="100" y="50" width="200" height="350" fill="none" stroke="#010073" strokeWidth="3" />

        {/* Door leaf */}
        <rect x="105" y="55" width="190" height="340" fill="#f0f0f0" stroke="#666" strokeWidth="2" />

        {/* Door panels */}
        <rect x="115" y="70" width="170" height="100" fill="white" stroke="#666" strokeWidth="1.5" />
        <rect x="115" y="180" width="170" height="100" fill="white" stroke="#666" strokeWidth="1.5" />
        <rect x="115" y="290" width="170" height="95" fill="white" stroke="#666" strokeWidth="1.5" />

        {/* Door handle */}
        <circle cx="260" cy="230" r="6" fill="#010073" />

        {/* Width dimension line */}
        <line x1="100" y1="420" x2="300" y2="420" stroke="#0dc74b" strokeWidth="2" markerEnd="url(#arrowgreen)" markerStart="url(#arrowgreen)" />
        <text x="200" y="445" textAnchor="middle" fontSize="16" fontWeight="bold" fill="#0dc74b">
          900mm (Min)
        </text>

        {/* Height dimension line */}
        <line x1="330" y1="50" x2="330" y2="400" stroke="#0dc74b" strokeWidth="2" markerEnd="url(#arrowgreen)" markerStart="url(#arrowgreen)" />
        <text x="360" y="230" fontSize="16" fontWeight="bold" fill="#0dc74b">
          2100mm
        </text>

        {/* Handle height */}
        <line x1="70" y1="230" x2="100" y2="230" stroke="#ff6b6b" strokeWidth="1.5" strokeDasharray="5,5" />
        <text x="40" y="235" fontSize="12" fill="#ff6b6b">
          900-1100mm
        </text>

        {/* Arrow markers */}
        <defs>
          <marker id="arrowgreen" markerWidth="10" markerHeight="10" refX="5" refY="5" orient="auto">
            <polygon points="0,0 10,5 0,10" fill="#0dc74b" />
          </marker>
        </defs>

        {/* Title box */}
        <rect x="100" y="460" width="200" height="30" fill="#010073" opacity="0.1" />
        <text x="200" y="480" textAnchor="middle" fontSize="12" fontWeight="600" fill="#010073">
          Residential Door - NBC 2016, Part-3
        </text>
      </svg>
    </div>
  );
};

// NBC Staircase Section Diagram
const NBCStaircaseSection: React.FC = () => {
  return (
    <div className="flex flex-col items-center">
      <h3 className="text-section font-semibold mb-4" style={{ color: "#010073" }}>
        NBC 2016 - Staircase Section (Clause 4.9)
      </h3>
      <svg width="500" height="400" viewBox="0 0 500 400" className="border border-border">
        {/* Ground line */}
        <line x1="50" y1="320" x2="450" y2="320" stroke="#666" strokeWidth="2" />

        {/* Staircase steps (8 steps shown) */}
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <g key={i}>
            {/* Tread */}
            <rect
              x={80 + i * 45}
              y={320 - (i + 1) * 35}
              width="45"
              height="4"
              fill="#010073"
              opacity="0.8"
            />
            {/* Riser */}
            <rect
              x={80 + i * 45}
              y={320 - (i + 1) * 35}
              width="4"
              height="35"
              fill="#010073"
              opacity="0.6"
            />
          </g>
        ))}

        {/* Handrail */}
        <line x1="80" y1="285" x2="440" y2="40" stroke="#0dc74b" strokeWidth="4" strokeLinecap="round" />

        {/* Riser dimension */}
        <line x1="60" y1="320" x2="60" y2="285" stroke="#ff6b6b" strokeWidth="2" markerEnd="url(#arrowred)" markerStart="url(#arrowred)" />
        <text x="25" y="305" fontSize="14" fontWeight="bold" fill="#ff6b6b">
          150-190mm
        </text>
        <text x="30" y="320" fontSize="11" fill="#666">(Riser)</text>

        {/* Tread dimension */}
        <line x1="80" y1="340" x2="125" y2="340" stroke="#0dc74b" strokeWidth="2" markerEnd="url(#arrowgreen2)" markerStart="url(#arrowgreen2)" />
        <text x="85" y="360" fontSize="14" fontWeight="bold" fill="#0dc74b">
          250-300mm
        </text>
        <text x="92" y="375" fontSize="11" fill="#666">(Tread)</text>

        {/* Handrail height */}
        <line x1="440" y1="320" x2="440" y2="40" stroke="#010073" strokeWidth="1.5" strokeDasharray="5,5" />
        <text x="445" y="180" fontSize="14" fontWeight="bold" fill="#010073">
          900mm (Min)
        </text>
        <text x="445" y="197" fontSize="11" fill="#666">Handrail Height</text>

        {/* Arrow markers */}
        <defs>
          <marker id="arrowred" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
            <polygon points="0,0 8,4 0,8" fill="#ff6b6b" />
          </marker>
          <marker id="arrowgreen2" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
            <polygon points="0,0 8,4 0,8" fill="#0dc74b" />
          </marker>
        </defs>

        {/* Title box */}
        <rect x="150" y="20" width="200" height="25" fill="#010073" opacity="0.1" />
        <text x="250" y="37" textAnchor="middle" fontSize="12" fontWeight="600" fill="#010073">
          Staircase Section - NBC 2016
        </text>
      </svg>
    </div>
  );
};

// MIDC Setback Plan Diagram
const MIDCSetbackPlan: React.FC = () => {
  return (
    <div className="flex flex-col items-center">
      <h3 className="text-section font-semibold mb-4" style={{ color: "#010073" }}>
        MIDC - Industrial Plot Setback Requirements
      </h3>
      <svg width="500" height="500" viewBox="0 0 500 500" className="border border-border">
        {/* Plot boundary */}
        <rect x="50" y="50" width="400" height="400" fill="none" stroke="#010073" strokeWidth="3" />

        {/* Building footprint */}
        <rect x="110" y="100" width="280" height="300" fill="#010073" opacity="0.15" stroke="#010073" strokeWidth="2" />

        {/* Front setback */}
        <rect x="50" y="50" width="400" height="50" fill="#0dc74b" opacity="0.2" />
        <text x="250" y="80" textAnchor="middle" fontSize="16" fontWeight="bold" fill="#0dc74b">
          Front: 6m (Min)
        </text>

        {/* Rear setback */}
        <rect x="50" y="400" width="400" height="50" fill="#0dc74b" opacity="0.2" />
        <text x="250" y="430" textAnchor="middle" fontSize="16" fontWeight="bold" fill="#0dc74b">
          Rear: 3m (Min)
        </text>

        {/* Left setback */}
        <rect x="50" y="50" width="60" height="400" fill="#ff6b6b" opacity="0.15" />
        <text x="80" y="250" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#ff6b6b" transform="rotate(-90 80 250)">
          Side: 3m
        </text>

        {/* Right setback */}
        <rect x="390" y="50" width="60" height="400" fill="#ff6b6b" opacity="0.15" />
        <text x="420" y="250" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#ff6b6b" transform="rotate(90 420 250)">
          Side: 3m
        </text>

        {/* Building label */}
        <text x="250" y="250" textAnchor="middle" fontSize="18" fontWeight="bold" fill="#010073">
          BUILDING
        </text>
        <text x="250" y="270" textAnchor="middle" fontSize="12" fill="#666">
          (Max Coverage: 40-50%)
        </text>

        {/* Road */}
        <rect x="0" y="0" width="500" height="40" fill="#666" opacity="0.3" />
        <text x="250" y="25" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#010073">
          ROAD
        </text>

        {/* Dimension lines */}
        <line x1="50" y1="470" x2="450" y2="470" stroke="#010073" strokeWidth="2" markerEnd="url(#arrow1)" markerStart="url(#arrow1)" />
        <text x="250" y="490" textAnchor="middle" fontSize="12" fill="#010073">
          Plot Width
        </text>

        <defs>
          <marker id="arrow1" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
            <polygon points="0,0 8,4 0,8" fill="#010073" />
          </marker>
        </defs>
      </svg>
    </div>
  );
};

// NBC Room Layout Diagram
const NBCRoomLayout: React.FC = () => {
  return (
    <div className="flex flex-col items-center">
      <h3 className="text-section font-semibold mb-4" style={{ color: "#010073" }}>
        NBC 2016 - Minimum Room Dimensions
      </h3>
      <svg width="500" height="400" viewBox="0 0 500 400" className="border border-border">
        {/* Living Room */}
        <rect x="50" y="50" width="200" height="150" fill="#0dc74b" opacity="0.15" stroke="#010073" strokeWidth="2" />
        <text x="150" y="115" textAnchor="middle" fontSize="16" fontWeight="bold" fill="#010073">
          Living Room
        </text>
        <text x="150" y="135" textAnchor="middle" fontSize="13" fill="#0dc74b">
          9.5 m² (Min)
        </text>
        <text x="150" y="150" textAnchor="middle" fontSize="11" fill="#666">
          Width: 2.4m Min
        </text>

        {/* Bedroom */}
        <rect x="270" y="50" width="180" height="120" fill="#ff6b6b" opacity="0.15" stroke="#010073" strokeWidth="2" />
        <text x="360" y="100" textAnchor="middle" fontSize="16" fontWeight="bold" fill="#010073">
          Bedroom
        </text>
        <text x="360" y="120" textAnchor="middle" fontSize="13" fill="#ff6b6b">
          7.5 m² (Min)
        </text>
        <text x="360" y="135" textAnchor="middle" fontSize="11" fill="#666">
          Width: 2.1m Min
        </text>

        {/* Kitchen */}
        <rect x="270" y="190" width="120" height="160" fill="#010073" opacity="0.15" stroke="#010073" strokeWidth="2" />
        <text x="330" y="260" textAnchor="middle" fontSize="16" fontWeight="bold" fill="#010073">
          Kitchen
        </text>
        <text x="330" y="280" textAnchor="middle" fontSize="13" fill="#010073">
          5.0 m²
        </text>
        <text x="330" y="295" textAnchor="middle" fontSize="11" fill="#666">
          Width: 1.8m Min
        </text>

        {/* Bathroom */}
        <rect x="50" y="220" width="90" height="130" fill="#666" opacity="0.15" stroke="#010073" strokeWidth="2" />
        <text x="95" y="275" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#010073">
          Bathroom
        </text>
        <text x="95" y="295" textAnchor="middle" fontSize="12" fill="#666">
          2.8 m²
        </text>

        {/* Corridor */}
        <rect x="160" y="220" width="90" height="130" fill="#0dc74b" opacity="0.1" stroke="#010073" strokeWidth="2" strokeDasharray="5,5" />
        <text x="205" y="280" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#010073">
          Corridor
        </text>
        <text x="205" y="295" textAnchor="middle" fontSize="11" fill="#0dc74b">
          1.0m Width
        </text>

        {/* Title */}
        <text x="250" y="380" textAnchor="middle" fontSize="12" fontWeight="600" fill="#010073">
          Typical Residential Layout - NBC 2016, Part-3, Cl. 4.1
        </text>
      </svg>
    </div>
  );
};

// NBC Window Elevation Diagram
const NBCWindowElevation: React.FC = () => {
  return (
    <div className="flex flex-col items-center">
      <h3 className="text-section font-semibold mb-4" style={{ color: "#010073" }}>
        NBC 2016 - Window & Ventilation Requirements
      </h3>
      <svg width="450" height="450" viewBox="0 0 450 450" className="border border-border">
        {/* Wall */}
        <rect x="50" y="50" width="350" height="300" fill="#f5f5f5" stroke="#666" strokeWidth="2" />

        {/* Window frame */}
        <rect x="125" y="120" width="200" height="140" fill="none" stroke="#010073" strokeWidth="3" />

        {/* Window panes */}
        <rect x="130" y="125" width="90" height="130" fill="#e3f2fd" stroke="#666" strokeWidth="2" opacity="0.7" />
        <rect x="230" y="125" width="90" height="130" fill="#e3f2fd" stroke="#666" strokeWidth="2" opacity="0.7" />

        {/* Window mullion */}
        <rect x="220" y="125" width="10" height="130" fill="#010073" opacity="0.3" />

        {/* Ventilator */}
        <rect x="130" y="270" width="190" height="30" fill="#c8e6c9" stroke="#0dc74b" strokeWidth="2" />
        <text x="225" y="288" textAnchor="middle" fontSize="11" fill="#0dc74b" fontWeight="600">
          Ventilator
        </text>

        {/* Window width dimension */}
        <line x1="125" y1="380" x2="325" y2="380" stroke="#0dc74b" strokeWidth="2" markerEnd="url(#arrowg)" markerStart="url(#arrowg)" />
        <text x="225" y="400" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#0dc74b">
          Min Width: 600mm
        </text>

        {/* Window height dimension */}
        <line x1="360" y1="120" x2="360" y2="260" stroke="#ff6b6b" strokeWidth="2" markerEnd="url(#arrowr)" markerStart="url(#arrowr)" />
        <text x="385" y="195" fontSize="14" fontWeight="bold" fill="#ff6b6b">
          Min: 1200mm
        </text>

        {/* Sill height */}
        <line x1="100" y1="350" x2="100" y2="260" stroke="#010073" strokeWidth="1.5" strokeDasharray="5,5" />
        <text x="75" y="310" fontSize="12" fill="#010073" transform="rotate(-90 75 310)">
          Sill: 750mm
        </text>

        {/* Floor area relation */}
        <rect x="80" y="420" width="290" height="20" fill="#010073" opacity="0.1" />
        <text x="225" y="434" textAnchor="middle" fontSize="11" fontWeight="600" fill="#010073">
          Window Area = 10-20% of Floor Area (NBC 2016)
        </text>

        <defs>
          <marker id="arrowg" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
            <polygon points="0,0 8,4 0,8" fill="#0dc74b" />
          </marker>
          <marker id="arrowr" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
            <polygon points="0,0 8,4 0,8" fill="#ff6b6b" />
          </marker>
        </defs>
      </svg>
    </div>
  );
};

// MIDC Industrial Layout Diagram
const MIDCIndustrialLayout: React.FC = () => {
  return (
    <div className="flex flex-col items-center">
      <h3 className="text-section font-semibold mb-4" style={{ color: "#010073" }}>
        MIDC - Industrial Building Layout Standards
      </h3>
      <svg width="550" height="450" viewBox="0 0 550 450" className="border border-border">
        {/* Building outline */}
        <rect x="100" y="80" width="350" height="250" fill="#010073" opacity="0.1" stroke="#010073" strokeWidth="3" />

        {/* Production area */}
        <rect x="110" y="90" width="230" height="230" fill="#0dc74b" opacity="0.15" stroke="#0dc74b" strokeWidth="2" />
        <text x="225" y="200" textAnchor="middle" fontSize="16" fontWeight="bold" fill="#010073">
          Production Area
        </text>
        <text x="225" y="220" textAnchor="middle" fontSize="12" fill="#666">
          Min Height: 4.5m
        </text>

        {/* Loading bay */}
        <rect x="350" y="90" width="90" height="100" fill="#ff6b6b" opacity="0.15" stroke="#ff6b6b" strokeWidth="2" />
        <text x="395" y="135" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#010073">
          Loading
        </text>
        <text x="395" y="150" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#010073">
          Bay
        </text>
        <text x="395" y="170" textAnchor="middle" fontSize="11" fill="#ff6b6b">
          4m × 4m
        </text>

        {/* Office area */}
        <rect x="350" y="200" width="90" height="120" fill="#666" opacity="0.15" stroke="#666" strokeWidth="2" />
        <text x="395" y="255" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#010073">
          Office /
        </text>
        <text x="395" y="270" textAnchor="middle" fontSize="13" fontWeight="bold" fill="#010073">
          Amenities
        </text>

        {/* Windows (multiple) */}
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={120 + i * 50}
            y="100"
            width="30"
            height="20"
            fill="#e3f2fd"
            stroke="#010073"
            strokeWidth="1.5"
          />
        ))}

        {/* Main entrance door */}
        <rect x="200" y="320" width="50" height="10" fill="#010073" opacity="0.6" />
        <text x="225" y="355" textAnchor="middle" fontSize="11" fill="#010073">
          Main Entry: 2m Wide
        </text>

        {/* Emergency exit */}
        <rect x="110" y="200" width="10" height="40" fill="#ff6b6b" opacity="0.6" />
        <text x="80" y="225" fontSize="10" fill="#ff6b6b">
          Emergency
        </text>
        <text x="85" y="237" fontSize="10" fill="#ff6b6b">
          Exit
        </text>

        {/* Ventilation requirement */}
        <text x="275" y="380" textAnchor="middle" fontSize="12" fontWeight="600" fill="#0dc74b">
          Ventilation: 1/10th Floor Area (Factory Act 1948)
        </text>

        {/* Building dimensions */}
        <line x1="100" y1="350" x2="450" y2="350" stroke="#010073" strokeWidth="2" markerEnd="url(#ar1)" markerStart="url(#ar1)" />
        <text x="275" y="370" textAnchor="middle" fontSize="12" fill="#010073">
          Variable (per plot size)
        </text>

        {/* Height clearance */}
        <line x1="480" y1="80" x2="480" y2="330" stroke="#0dc74b" strokeWidth="2" markerEnd="url(#ar2)" markerStart="url(#ar2)" />
        <text x="510" y="210" fontSize="13" fontWeight="bold" fill="#0dc74b">
          Min 4.5m
        </text>
        <text x="505" y="225" fontSize="10" fill="#666">
          (Production)
        </text>

        {/* Title */}
        <text x="275" y="420" textAnchor="middle" fontSize="12" fontWeight="600" fill="#010073">
          MIDC Industrial Building - Factory Act 1948 & MIDC DCR
        </text>

        <defs>
          <marker id="ar1" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
            <polygon points="0,0 8,4 0,8" fill="#010073" />
          </marker>
          <marker id="ar2" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
            <polygon points="0,0 8,4 0,8" fill="#0dc74b" />
          </marker>
        </defs>
      </svg>
    </div>
  );
};

export default DiagramRenderer;
