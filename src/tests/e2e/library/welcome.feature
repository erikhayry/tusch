Feature: Welcome section

  @REQ-234-1
  Scenario: A new visitor is welcomed with two ways to start
    Given I have never used the app
    When I open my library
    Then the welcome section offers "Make a comic with AI" and "Write one yourself", with equal weight
    And neither opens Settings

  @REQ-234-2
  Scenario: The welcome section is gone once I have made a comic
    Given I saved my OpenAI key
    And I made a comic from the article "https://example.com/article"
    When I open my library
    Then I see no welcome section

  @REQ-234-3
  Scenario Outline: A key can be saved in the first-run key step
    Given I have never used the app
    When I choose "Make a comic with AI" in my empty library, save the key "<key>" and close any dialog that opens
    Then <result>
    Examples:
      | key            | result                                                                                                        |
      | sk-new-key     | the models dialog had opened, and the composer opens with focus in the source field                          |
      | an invalid key | no dialog had opened, and the key step says "OpenAI didn't accept this key. Check it and try again." under its key field |

  @REQ-480-1
  Scenario: Choose models right after saving a key in the welcome section
    Given I have never used the app
    And I open my library
    When I save my OpenAI key in the welcome section
    And I choose the models "gpt-6-luna" and "gpt-image-2.5-flare" in the dialog that opens and save them
    Then the dialog closes
    And Settings shows the current models "gpt-6-luna" and "gpt-image-2.5-flare"

  @REQ-532-2
  Scenario: The welcome section sits above the main heading
    Given I have never used the app
    When I open my library
    Then "Welcome to Tusch" is a heading one level below "Your comics", shown above it
