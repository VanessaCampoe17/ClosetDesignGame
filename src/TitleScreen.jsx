import "./TitleScreen.css";

function TitleScreen({ onStart }) {
    return (
        <div className="title-screen">
            <div className="title-card">

                {/* Clothing hanger */}
                <svg
                    width="90"
                    height="65"
                    viewBox="0 0 100 75"
                    fill="none"
                    stroke="#66666e"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    <path d="M40 15 Q40 2 50 2 Q65 2 57 15 L50 22 L90 50 Q95 55 87 55 H13 Q5 55 10 50 L50 22" />
                </svg>

                <div className="title-decoration">
                    ♡ ✧ ♡
                </div>

                <h1>Closet Game<br />Design</h1>

                <p>Create · Style · Express</p>

                {/* Opens the design studio */}
                <button
                    className="start-button"
                    onClick={onStart}
                >
                    ♡ Start Game
                </button>

                <p className="title-footer">
                    Your closet, your style.
                </p>

            </div>
        </div>
    );
}

export default TitleScreen;