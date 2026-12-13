Feature: AI models on Settings

  @REQ-469-1
  Scenario: No current models without a key
    When I open Settings before saving an OpenAI key
    Then I see no current models heading or list

  @REQ-469-2
  Scenario: The current models show once I save a key and choose models
    Given I'm on Settings before saving an OpenAI key
    When I save my OpenAI key there and save the models "gpt-6-luna" and "gpt-image-2.5-flare" in the dialog that opens
    Then I see the current models "gpt-6-luna" and "gpt-image-2.5-flare", without a reload

  @REQ-480-2
  Scenario: Put off choosing models
    Given I'm on Settings before saving an OpenAI key
    When I save my OpenAI key there
    And I close the models dialog with "Later"
    Then I see no current models heading or list

  @REQ-480-3
  Scenario: No models dialog once models are saved
    Given I saved my OpenAI key and the models "gpt-6-luna" and "gpt-image-2.5-flare"
    When I save my OpenAI key again on Settings
    Then no models dialog opens

  @REQ-480-4
  Scenario: No models dialog for an invalid key
    Given I'm on Settings before saving an OpenAI key
    When I try to save an invalid OpenAI key there
    Then no models dialog opens
