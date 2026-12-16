Feature: The locale files

  @REQ-342-2
  Scenario Outline: The locale files have the same keys and every key is used
    Given a copy of the app's messages and code<change>
    When I run the messages check on it
    Then it <result>

    Examples:
      | change                                                 | result                                          |
      |                                                        | passes                                          |
      | , without the key "tusch" in "sv-se.json"              | fails, naming "tusch" and "sv-se.json"          |
      | , with a key "unusedProbeKey" no code uses in both files | fails, naming "unusedProbeKey" and "en.json"   |
