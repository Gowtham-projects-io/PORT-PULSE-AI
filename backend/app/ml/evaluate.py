from .predict import get_model_and_metrics


def get_model_evaluation_summary() -> dict:
    _, metrics = get_model_and_metrics()
    return metrics
