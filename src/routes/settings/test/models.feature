Feature: AI models on Settings

  @REQ-469-1
  Scenario: No current models without a key
    When I open Settings before saving an OpenAI key
    Then I see no current models heading or list

  @REQ-469-2
  Scenario: The current models show once I save a key and choose models
    Given I'm on Settings before saving an OpenAI key
    When I save my OpenAI key there and save the models "gpt-6-luna" and "gpt-image-2.5-flare"
    Then I see the current models "gpt-6-luna" and "gpt-image-2.5-flare", without a reload
